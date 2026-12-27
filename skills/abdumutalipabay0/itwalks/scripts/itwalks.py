#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["mujoco>=4.0.0", "numpy>=1.26", "pillow>=10"]
# ///
"""itwalks: describe a robot, and it learns to walk.  https://github.com/abdumutalipabay0/itwalks  (MIT)"""
from __future__ import annotations

import argparse
import base64
import contextlib
import copy
import fnmatch
import html
import inspect
import io
import json
import math
import os
import re
import secrets
import shlex
import shutil
import signal
import subprocess
import sys
import threading
import time
import types
import urllib.parse
import weakref
import xml.etree.ElementTree as ET
import zlib
from html import escape
from pathlib import Path

if sys.version_info < (3, 11):
    sys.exit(f"itwalks needs Python 3.11 or newer; this is {sys.version.split()[0]}.\n"
             "Easiest: install uv (https://docs.astral.sh/uv) and run `uv run itwalks.py ...`: it fetches the right Python by itself.")

if sys.platform.startswith("linux") and not os.environ.get("DISPLAY"):
    os.environ.setdefault("MUJOCO_GL", "egl")          # pictures without a screen

try:
    import mujoco
    import numpy as np
    from mujoco import rollout as mjrollout
except ImportError as e:
    sys.exit(f"itwalks needs mujoco, numpy and pillow ({e}).\n"
             "  python3 -m venv .venv && .venv/bin/pip install mujoco numpy pillow\nor run it with: uv run itwalks.py")
if int(mujoco.__version__.split(".")[0]) < 4:
    sys.exit(f"itwalks needs MuJoCo 4 or newer; this is {mujoco.__version__}. Run: pip install -U mujoco")

__version__ = "0.2.0"
CTRL_DT = 0.02              # the controller runs at 50 Hz, like a hobby servo
FULL = mujoco.mjtState.mjSTATE_FULLPHYSICS
SIGNALS = ["roll", "pitch", "heading", "roll_rate", "pitch_rate", "yaw_rate"]
ODD = np.array([-1, 1, -1, -1, 1, -1.0])     # sign of each signal seen in a left-right mirror
SIG_SCALE = np.array([1, 1, 1, .1, .1, .1])
WAVES = ("off", "sin", "cos", "sin2", "cos2")

# Known servos, all at `volts`. torque: N*m when blocked, what heat and current are counted against. lift: N*m it can move, only where that is less. speed: rad/s
# without load. mass: kg. size: m. amps: stall current. idle: least and most amps while it turns without load. rated: the maker's own limit for lasting load,
# as a share of torque. What is missing nobody lists: it gets an estimate. basis: is the strength measured, measured on a similar one, or only listed?
# copies: how many were measured. also: other spellings. Every number with its source: references/servos.md
# holds: N*m it resisted without giving way, where somebody measured that and it is more than `lift`. at: [volts, torque] at several volts, where somebody gives them.
# seen: how many question threads and README files of walking robots name it
# servos.json, written by web/make_servos.py: do not edit here
SERVOS = {
    "SG90": {"torque": 0.124, "speed": 8.7, "mass": 0.009, "size": [0.023, 0.012, 0.029], "volts": 5, "volts_max": 6, "amps": 0.6, "idle": [0.09, 0.25], "class": "9g", "basis": "measured", "copies": 2, "seen": 106, "also": ["SG90 9g", "9g servo", "SG90s"]},
    "ES08MA-II": {"torque": 0.148, "speed": 8.7, "mass": 0.012, "size": [0.023, 0.0115, 0.024], "volts": 4.8, "volts_max": 6, "at": [[4.8, 0.148], [6, 0.178]], "class": "9g", "basis": "listed", "copies": 0, "seen": 2, "also": ["ES08MA", "ES08MAII", "ES08MA 2"]},
    "MG90S": {"torque": 0.118, "speed": 10.5, "mass": 0.0134, "size": [0.023, 0.012, 0.029], "volts": 5, "volts_max": 6, "amps": 0.7, "idle": [0.1, 0.25], "class": "9g", "basis": "measured", "copies": 22, "seen": 89, "also": ["MG90 S", "MG90"]},
    "MG92B": {"torque": 0.304, "speed": 8.1, "mass": 0.0138, "size": [0.023, 0.012, 0.031], "volts": 5, "volts_max": 6.6, "at": [[5, 0.304], [6, 0.343]], "class": "9g", "basis": "listed", "copies": 0, "seen": 11, "also": []},
    "MG90D": {"torque": 0.206, "speed": 10.5, "mass": 0.013, "size": [0.0228, 0.0122, 0.0285], "volts": 4.8, "volts_max": 6.6, "amps": 0.7, "idle": [0.12, 0.25], "at": [[4.8, 0.206], [6.6, 0.235]], "class": "9g", "basis": "listed", "copies": 0, "seen": 6, "also": ["TowerPro MG90D"]},
    "SG92R": {"torque": 0.244, "speed": 10.5, "mass": 0.009, "size": [0.023, 0.0122, 0.027], "volts": 5, "volts_max": 6, "amps": 0.65, "class": "9g", "basis": "measured", "copies": 1, "seen": 3, "also": ["TowerPro SG92R", "SG92"]},
    "HXT900": {"torque": 0.118, "speed": 8.7, "mass": 0.0091, "size": [0.021, 0.012, 0.022], "volts": 4.8, "volts_max": 6, "amps": 0.7, "idle": [0.1, 0.1], "class": "9g", "basis": "listed", "copies": 0, "seen": 3, "also": ["Hextronik HXT900"]},
    "SF006PRO": {"torque": 0.49, "lift": 0.216, "speed": 6.2, "mass": 0.0135, "size": [0.0228, 0.012, 0.0272], "volts": 5, "volts_max": 6, "amps": 1.2, "idle": [0.35, 0.35], "rated": 0.15, "class": "9g", "basis": "listed", "copies": 0, "seen": 0, "also": ["SF006 Pro", "PiDog V2 servo", "SunFounder SF006PRO"]},
    "FS90": {"torque": 0.127, "speed": 8.7, "mass": 0.009, "size": [0.0232, 0.0125, 0.022], "volts": 4.8, "volts_max": 6, "amps": 0.7, "idle": [0.1, 0.1], "at": [[4.8, 0.127], [6, 0.147]], "class": "9g", "basis": "listed", "copies": 0, "seen": 2, "also": ["Feetech FS90", "FS90-FB", "FS90-C"]},
    "HD-1160A": {"torque": 0.196, "speed": 8.7, "mass": 0.017, "size": [0.028, 0.0132, 0.0296], "volts": 4.8, "volts_max": 6, "amps": 0.68, "idle": [0.16, 0.16], "at": [[4.8, 0.196], [6, 0.265]], "class": "mini", "basis": "listed", "copies": 0, "seen": 1, "also": ["Power HD 1160A", "HD1160A"]},
    "Mini Pupper servo": {"torque": 0.343, "speed": 10.47, "mass": 0.0125, "size": [0.0232, 0.012, 0.0255], "volts": 6, "volts_max": 7.4, "amps": 1.2, "idle": [0.17, 0.17], "rated": 0.33, "class": "9g", "basis": "listed", "copies": 0, "seen": 0, "also": ["MP-Servo", "Mini Pupper 1 servo"]},
    "S3003": {"torque": 0.314, "speed": 4.55, "mass": 0.037, "size": [0.04, 0.02, 0.036], "volts": 4.8, "volts_max": 6, "amps": 0.43, "idle": [0.105, 0.105], "at": [[4.8, 0.314], [6, 0.402]], "class": "standard", "basis": "listed", "copies": 0, "seen": 3, "also": ["Futaba 3003"]},
    "SG5010": {"torque": 0.356, "speed": 5.51, "mass": 0.047, "size": [0.0406, 0.0205, 0.038], "volts": 5, "volts_max": 6, "amps": 0.6, "class": "standard", "basis": "measured", "copies": 1, "seen": 3, "also": ["SG-5010", "SG 5010", "TowerPro SG5010"]},
    "HS-422": {"torque": 0.382, "speed": 6.54, "mass": 0.0455, "size": [0.0406, 0.0198, 0.0366], "volts": 6, "volts_max": 6, "amps": 0.75, "idle": [0.13, 0.18], "at": [[4.8, 0.304], [6, 0.382]], "class": "standard", "basis": "listed", "copies": 0, "seen": 1, "also": ["HS422", "HS-425BB", "Hitec 422"]},
    "HS-311": {"torque": 0.363, "speed": 6.98, "mass": 0.043, "size": [0.04, 0.02, 0.0365], "volts": 6, "volts_max": 6, "amps": 0.8, "idle": [0.16, 0.18], "at": [[4.8, 0.294], [6, 0.363]], "class": "standard", "basis": "listed", "copies": 0, "seen": 1, "also": ["HS311", "HS-322HD", "HS322HD", "HS-322", "Hitec 311", "Hitec 322"]},
    "HS-475HB": {"torque": 0.539, "speed": 5.82, "mass": 0.04, "size": [0.0388, 0.0198, 0.036], "volts": 6, "volts_max": 6, "amps": 1.1, "at": [[4.8, 0.431], [6, 0.539]], "class": "standard", "basis": "listed", "copies": 0, "seen": 1, "also": ["HS475HB", "HS-475", "HS475", "Hitec 475"]},
    "HS-485HB": {"torque": 0.588, "speed": 5.82, "mass": 0.045, "size": [0.0398, 0.0198, 0.038], "volts": 6, "volts_max": 6, "amps": 1.2, "idle": [0.15, 0.2], "at": [[4.8, 0.471], [6, 0.588]], "class": "standard", "basis": "listed", "copies": 0, "seen": 0, "also": ["HS485HB", "HS-485", "HS485", "Hitec 485", "HS-488HB"]},
    "HS-645MG": {"torque": 0.941, "speed": 5.24, "mass": 0.0552, "size": [0.0406, 0.0198, 0.0378], "volts": 6, "volts_max": 6, "amps": 2.5, "idle": [0.11, 0.45], "at": [[4.8, 0.755], [6, 0.941]], "class": "standard", "basis": "listed", "copies": 0, "seen": 5, "also": ["HS645MG", "HS-645", "HS645", "Hitec 645", "HS 645 MG", "HS-648MG"]},
    "HS-5645MG": {"torque": 1.187, "speed": 5.82, "mass": 0.06, "size": [0.0406, 0.0198, 0.0378], "volts": 6, "volts_max": 6, "amps": 2.4, "idle": [0.35, 0.45], "at": [[4.8, 1.01], [6, 1.187]], "class": "standard", "basis": "listed", "copies": 0, "seen": 2, "also": ["HS5645MG", "HS-5645", "HS5645", "Hitec 5645"]},
    "MG995": {"torque": 0.96, "speed": 7.0, "mass": 0.055, "size": [0.041, 0.02, 0.043], "volts": 6, "volts_max": 6.6, "amps": 2.0, "idle": [0.17, 0.4], "at": [[5, 0.776], [6, 0.96], [7.2, 1.06]], "class": "standard", "basis": "measured", "copies": 3, "seen": 24, "also": ["MG995R", "MG 995"]},
    "MG996R": {"torque": 0.96, "speed": 7.0, "mass": 0.055, "size": [0.041, 0.02, 0.043], "volts": 6, "volts_max": 6.6, "amps": 2.0, "idle": [0.17, 0.4], "at": [[5, 0.776], [6, 0.96], [7.2, 1.06]], "class": "standard", "basis": "similar", "copies": 3, "seen": 93, "also": ["MG996", "MG 996 R", "MG966R"]},
    "MG946R": {"torque": 0.96, "speed": 6.2, "mass": 0.055, "size": [0.0407, 0.0197, 0.0429], "volts": 6, "volts_max": 6.6, "amps": 2.0, "idle": [0.17, 0.4], "at": [[5, 0.776], [6, 0.96], [7.2, 1.06]], "class": "standard", "basis": "similar", "copies": 3, "seen": 2, "also": ["MG946", "MG 946 R", "TowerPro MG946R"]},
    "MG958": {"torque": 1.77, "speed": 7.0, "mass": 0.065, "size": [0.0402, 0.0201, 0.0368], "volts": 6.6, "volts_max": 6.6, "amps": 5.0, "class": "standard", "basis": "measured", "copies": 1, "seen": 1, "also": ["MG 958", "TowerPro MG958"]},
    "RDS3115": {"torque": 1.31, "speed": 7.5, "mass": 0.06, "size": [0.04, 0.02, 0.04], "volts": 6.8, "volts_max": 6.8, "amps": 2.9, "class": "standard", "basis": "estimate", "copies": 0, "seen": 2, "also": ["RDS3115MG", "RDS3115 MG", "DS3115", "DS3115MG"]},
    "DS3218": {"torque": 1.67, "speed": 7.5, "mass": 0.06, "size": [0.04, 0.02, 0.0405], "volts": 6.8, "volts_max": 6.8, "amps": 3.0, "at": [[5, 1.19], [6, 1.3], [6.8, 1.67]], "class": "standard", "basis": "measured", "copies": 2, "seen": 16, "also": ["DS3218MG", "ANNIMOS 20KG", "Miuzei 20KG"]},
    "DS3218 PRO": {"torque": 1.36, "speed": 10.5, "mass": 0.06, "size": [0.04, 0.02, 0.0405], "volts": 6.8, "volts_max": 6.8, "amps": 3.4, "class": "standard", "basis": "estimate", "copies": 0, "seen": 1, "also": ["DS3218PRO", "DS3218PRO-180", "DS3218PRO-270", "DS3218MG PRO"]},
    "RDS3218": {"torque": 1.94, "speed": 6.2, "mass": 0.06, "size": [0.04, 0.02, 0.04], "volts": 6.8, "volts_max": 6.8, "amps": 2.9, "class": "standard", "basis": "estimate", "copies": 0, "seen": 2, "also": ["RDS3218MG", "RDS3218 MG", "RDS3120", "RDS3120MG"]},
    "DS3225": {"torque": 1.95, "speed": 7.5, "mass": 0.06, "size": [0.04, 0.02, 0.0405], "volts": 6.8, "volts_max": 6.8, "amps": 3.5, "at": [[5, 1.58], [6, 1.89], [6.8, 1.95]], "class": "standard", "basis": "measured", "copies": 1, "seen": 11, "also": ["DS3225MG"]},
    "RDS3225": {"torque": 2.3, "speed": 6.2, "mass": 0.06, "size": [0.04, 0.02, 0.04], "volts": 6.8, "volts_max": 6.8, "amps": 3.4, "class": "standard", "basis": "estimate", "copies": 0, "seen": 2, "also": ["RDS3225MG", "DS3230", "DS3230MG"]},
    "DS3225SG": {"torque": 2.25, "speed": 11.6, "mass": 0.06, "size": [0.04, 0.02, 0.0405], "volts": 7.4, "volts_max": 7.4, "amps": 1.6, "at": [[6, 2.18], [7.4, 2.25]], "class": "standard", "basis": "measured", "copies": 1, "seen": 0, "also": ["DS3225 SG", "DS3225 coreless"]},
    "DS3230 PRO": {"torque": 1.64, "speed": 11.6, "mass": 0.06, "size": [0.04, 0.02, 0.0405], "volts": 6.8, "volts_max": 6.8, "amps": 4.6, "class": "standard", "basis": "estimate", "copies": 0, "seen": 1, "also": ["DS3230PRO", "DS3230PRO-180", "DS3230PRO-270", "DS3230MG PRO"]},
    "DS3235": {"torque": 2.24, "speed": 7.6, "mass": 0.06, "size": [0.04, 0.02, 0.0385], "volts": 7.4, "volts_max": 7.4, "amps": 2.84, "idle": [0.25, 0.25], "at": [[6, 2.05], [7.4, 2.24]], "class": "standard", "basis": "measured", "copies": 2, "seen": 6, "also": ["DS3235SG", "DS3235-270", "L-DS3235", "DS3235 coreless", "ZOSKAY 35KG"]},
    "DS3240": {"torque": 3.1, "speed": 6.2, "mass": 0.06, "size": [0.04, 0.02, 0.0405], "volts": 6.8, "volts_max": 6.8, "amps": 4.6, "class": "standard", "basis": "estimate", "copies": 0, "seen": 3, "also": ["DS3240MG"]},
    "DS5160": {"torque": 4.12, "speed": 7.0, "mass": 0.158, "size": [0.065, 0.03, 0.048], "volts": 7.4, "volts_max": 8.4, "amps": 6.4, "class": "large", "basis": "estimate", "copies": 0, "seen": 2, "also": ["RDS5160", "DS5160MG", "RDS5160MG"]},
    "DS5180": {"torque": 5.77, "speed": 5.0, "mass": 0.158, "size": [0.065, 0.03, 0.048], "volts": 7.4, "volts_max": 8.4, "amps": 6.4, "class": "large", "basis": "estimate", "copies": 0, "seen": 2, "also": ["DS5180MG", "DS5180SSG", "RDS5180"]},
    "PDI-6221MG": {"torque": 1.21, "speed": 6.5, "mass": 0.062, "size": [0.0405, 0.0202, 0.038], "volts": 6, "volts_max": 6, "amps": 3.2, "class": "standard", "basis": "measured", "copies": 2, "seen": 1, "also": ["JX PDI-6221MG", "PDI6221", "JX6221", "JX 6221MG", "6221MG"]},
    "PDI-HV5523MG": {"torque": 1.24, "speed": 6.2, "mass": 0.0556, "size": [0.0405, 0.0202, 0.038], "volts": 7.4, "volts_max": 8.4, "amps": 3.0, "class": "standard", "basis": "estimate", "copies": 0, "seen": 17, "also": ["HV5523MG", "HV5523", "JX PDI-HV5523MG", "JX HV5523MG", "PDI-HV6223MG", "HV6223MG", "JX PDI-HV6223MG"]},
    "CLS6336HV": {"torque": 2.89, "speed": 9.5, "mass": 0.063, "size": [0.0405, 0.0202, 0.04], "volts": 7.4, "volts_max": 8.4, "at": [[6.6, 2.26], [7.4, 2.89]], "class": "standard", "basis": "similar", "copies": 1, "seen": 11, "also": ["CLS6336", "JX CLS6336HV", "JX CLS6336", "PDI-CLS6336HV"]},
    "LD-20MG": {"torque": 1.853, "speed": 5.24, "mass": 0.068, "size": [0.04, 0.02, 0.0405], "volts": 7, "volts_max": 7.4, "amps": 2.5, "idle": [0.1, 0.1], "class": "standard", "basis": "measured", "copies": 1, "seen": 0, "also": ["LD20MG", "LD 20MG", "LewanSoul LD-20MG", "HPS-2018", "HPS-2018MG", "HPS2018"]},
    "LD-220MG": {"torque": 1.853, "speed": 6.54, "mass": 0.068, "size": [0.04, 0.02, 0.0405], "volts": 7.4, "volts_max": 8.4, "amps": 2.7, "idle": [0.1, 0.1], "class": "standard", "basis": "similar", "copies": 1, "seen": 1, "also": ["LD220MG", "LD-220", "Hiwonder LD-220MG"]},
    "LD-27MG": {"torque": 1.9, "speed": 6.5, "mass": 0.068, "size": [0.04, 0.02, 0.0405], "volts": 7.4, "volts_max": 7.4, "amps": 2.7, "idle": [0.1, 0.1], "at": [[6, 1.72], [6.6, 1.775], [7.4, 1.9]], "class": "standard", "basis": "measured", "copies": 1, "seen": 0, "also": ["LD27MG", "LD-27", "HPS-2027MG", "HPS-2027"]},
    "LF-20MG": {"torque": 2.13, "speed": 6.5, "mass": 0.06, "size": [0.0407, 0.0205, 0.0395], "volts": 6.6, "volts_max": 6.6, "amps": 3.5, "at": [[6, 1.975], [6.6, 2.13]], "class": "standard", "basis": "measured", "copies": 3, "seen": 0, "also": ["Power HD LF-20MG", "LF20MG", "LW-20MG", "Power HD LW-20MG", "LW20MG"]},
    "TD-8120MG": {"torque": 2.24, "speed": 7.5, "mass": 0.056, "size": [0.04, 0.0205, 0.0405], "volts": 7.2, "volts_max": 7.2, "amps": 3.4, "idle": [0.21, 0.26], "class": "standard", "basis": "listed", "copies": 0, "seen": 1, "also": ["TD8120MG", "TD-8120", "TD8120", "8120MG", "Diymore 8120MG", "TianKongRC TD-8120MG"]},
    "EZ-Robot HDD": {"torque": 1.863, "speed": 4.76, "mass": 0.07, "size": [0.045, 0.02, 0.035], "volts": 7.4, "volts_max": 8.4, "amps": 3.0, "class": "standard", "basis": "listed", "copies": 0, "seen": 1, "also": ["EZ-Robot servo", "EZ-Robot Heavy Duty Servo", "HDD servo"]},
    "STS3215": {"bus": "feetech", "torque": 1.91, "speed": 5.5, "mass": 0.055, "size": [0.0452, 0.0247, 0.035], "volts": 7.4, "volts_max": 7.4, "amps": 2.5, "idle": [0.15, 0.15], "rated": 0.26, "at": [[6, 1.618], [7.4, 1.91]], "class": "bus 45x25", "basis": "listed", "copies": 0, "seen": 30, "also": ["STS3215-7.4V", "ST3215-7.4V", "ST3215 7.4V", "STS3215-C001", "ST-3215-C001"]},
    "STS3215-12V": {"bus": "feetech", "torque": 2.94, "speed": 4.7, "mass": 0.055, "size": [0.0452, 0.0247, 0.035], "volts": 12, "volts_max": 12.6, "amps": 2.7, "idle": [0.18, 0.2], "rated": 0.33, "class": "bus 45x25", "basis": "measured", "copies": 1, "seen": 17, "also": ["ST3215", "ST3215-12V", "STS3215 12V", "STS3215-C018", "ST-3215-C018", "STS3215-C047", "ST-3215-C047"]},
    "STS3250": {"bus": "feetech", "torque": 4.9, "speed": 8.1, "mass": 0.0745, "size": [0.045, 0.025, 0.035], "volts": 12, "volts_max": 12, "amps": 4.7, "idle": [0.28, 0.28], "rated": 0.32, "class": "bus 45x25", "basis": "measured", "copies": 1, "seen": 4, "also": ["ST3250", "STS3250-C001", "ST-3250-C002", "STS3250-C002", "ST-3250-C001"]},
    "SCS0009": {"bus": "feetech-scs", "torque": 0.226, "speed": 10.5, "mass": 0.0132, "size": [0.0232, 0.0121, 0.0253], "volts": 6, "volts_max": 7.4, "amps": 1.0, "idle": [0.15, 0.15], "rated": 0.33, "class": "bus 23x12", "basis": "listed", "copies": 0, "seen": 3, "also": ["SC09", "SC-0090", "SC-0090-C001", "Waveshare SC09"]},
    "STS3032": {"bus": "feetech", "torque": 0.441, "speed": 11.6, "mass": 0.02, "size": [0.023, 0.012, 0.0275], "volts": 6, "volts_max": 6, "amps": 1.2, "idle": [0.15, 0.15], "rated": 0.33, "class": "bus 23x12", "basis": "listed", "copies": 0, "seen": 2, "also": ["ST3032", "ST-3032-C001", "STS3032-C036", "ST-3032-C036"]},
    "HD-1910": {"bus": "feetech-hd", "torque": 1.06, "lift": 0.7, "speed": 11.8, "mass": 0.021, "size": [0.034, 0.02, 0.023], "volts": 7.4, "volts_max": 8.4, "amps": 2.0, "idle": [0.21, 0.21], "rated": 0.25, "class": "bus HD-1910", "basis": "estimate", "copies": 0, "seen": 11, "also": ["HD-1910-C001", "HD1910M", "HD-1910M-C001", "Feetech 1910", "CF12-6", "Waveshare CF12-6"]},
    "HL-2915": {"bus": "feetech-hls", "torque": 1.393, "lift": 0.89, "speed": 11.5, "mass": 0.0278, "size": [0.034, 0.02, 0.023], "volts": 12, "volts_max": 12.6, "amps": 1.5, "idle": [0.16, 0.16], "rated": 0.32, "class": "bus HD-1910", "basis": "estimate", "copies": 0, "seen": 2, "also": ["HL-2915-C001", "Feetech HL-2915"]},
    "ST3020": {"bus": "feetech", "torque": 2.452, "speed": 6.3, "mass": 0.0617, "size": [0.0402, 0.0202, 0.04], "volts": 12, "volts_max": 14, "amps": 2.7, "idle": [0.2, 0.2], "class": "bus 40x20", "basis": "listed", "copies": 0, "seen": 3, "also": ["STS3020", "ST3020 12V", "Waveshare ST3020"]},
    "SCS15": {"bus": "feetech-scs", "torque": 1.53, "speed": 6.7, "mass": 0.0582, "size": [0.0402, 0.0202, 0.04], "volts": 7.4, "volts_max": 8.4, "amps": 2.5, "idle": [0.27, 0.27], "rated": 0.33, "class": "bus 40x20", "basis": "listed", "copies": 0, "seen": 1, "also": ["SC15", "SCS15-C022", "SC-1500-C022", "Waveshare SC15"]},
    "LX-16A": {"bus": "hiwonder", "torque": 1.667, "speed": 5.5, "mass": 0.052, "size": [0.0452, 0.0247, 0.0363], "volts": 7.4, "volts_max": 8.4, "amps": 1.9, "idle": [0.1, 0.1], "class": "bus 45x25", "basis": "listed", "copies": 0, "seen": 9, "also": ["LX16A", "LewanSoul LX-16A"]},
    "HTD-45H": {"bus": "hiwonder", "torque": 4.413, "speed": 5.8, "mass": 0.064, "size": [0.04, 0.0201, 0.04], "volts": 11.1, "volts_max": 12.6, "amps": 3.0, "idle": [0.1, 0.1], "rated": 0.33, "class": "bus 40x20", "basis": "listed", "copies": 0, "seen": 1, "also": ["Hiwonder HTD-45H"]},
    "HTS-30HS": {"bus": "hiwonder", "torque": 2.942, "speed": 10.5, "mass": 0.064, "size": [0.04, 0.02, 0.0405], "volts": 12, "volts_max": 12.6, "amps": 3.2, "idle": [0.1, 0.1], "rated": 0.33, "class": "bus 40x20", "basis": "listed", "copies": 0, "seen": 1, "also": ["Hiwonder HTS-30HS"]},
    "XL330-M288": {"bus": "dynamixel", "torque": 0.52, "speed": 10.8, "mass": 0.018, "size": [0.02, 0.034, 0.026], "volts": 5, "volts_max": 6, "amps": 1.47, "at": [[5, 0.52], [6, 0.6]], "class": "bus XL330", "basis": "listed", "copies": 0, "seen": 26, "also": ["XL330", "XL330-M288-T"]},
    "XL430-W250": {"bus": "dynamixel", "torque": 1.5, "lift": 0.95, "speed": 6.4, "mass": 0.0572, "size": [0.0285, 0.0465, 0.034], "volts": 12, "volts_max": 12, "amps": 1.4, "idle": [0.15, 0.22], "holds": 1.4, "class": "bus XL430", "basis": "similar", "copies": 1, "seen": 5, "also": ["XL430", "XL430-W250-T", "2XL430", "2XL430-W250"]},
    "AX-12A": {"bus": "dynamixel1", "torque": 1.5, "lift": 0.75, "speed": 6.2, "mass": 0.0546, "size": [0.032, 0.05, 0.04], "volts": 12, "volts_max": 12, "amps": 1.5, "rated": 0.2, "holds": 1.82, "class": "bus AX", "basis": "measured", "copies": 2, "seen": 18, "also": ["AX-12", "AX-12+", "Dynamixel AX-12"]},
    "AX-18A": {"bus": "dynamixel1", "torque": 1.8, "lift": 0.95, "speed": 10.2, "mass": 0.0559, "size": [0.032, 0.05, 0.04], "volts": 12, "volts_max": 12, "amps": 2.2, "rated": 0.2, "holds": 2.55, "class": "bus AX", "basis": "measured", "copies": 1, "seen": 4, "also": ["AX-18", "AX-18F", "Dynamixel AX-18"]},
    "XL-320": {"bus": "xl320", "torque": 0.39, "speed": 11.9, "mass": 0.0167, "size": [0.024, 0.036, 0.027], "volts": 7.4, "volts_max": 8.4, "amps": 1.1, "idle": [0.18, 0.18], "rated": 0.2, "class": "bus XL-320", "basis": "listed", "copies": 0, "seen": 6, "also": ["Dynamixel XL-320"]},
    "XC330-M288": {"bus": "dynamixel", "torque": 0.93, "lift": 0.68, "speed": 8.5, "mass": 0.023, "size": [0.02, 0.034, 0.026], "volts": 5, "volts_max": 6, "amps": 1.8, "idle": [0.23, 0.34], "class": "bus XL330", "basis": "listed", "copies": 0, "seen": 3, "also": ["XC330", "XC330-M288-T", "Dynamixel XC330"]},
    "XC330-T288": {"bus": "dynamixel", "torque": 1.0, "lift": 0.71, "speed": 7.4, "mass": 0.023, "size": [0.02, 0.034, 0.026], "volts": 12, "volts_max": 12, "amps": 0.88, "idle": [0.1, 0.15], "holds": 1.75, "class": "bus XL330", "basis": "measured", "copies": 1, "seen": 0, "also": ["XC330-T288-T"]},
    "XC430-W240": {"bus": "dynamixel", "torque": 1.9, "lift": 1.25, "speed": 7.3, "mass": 0.065, "size": [0.0285, 0.0465, 0.034], "volts": 12, "volts_max": 14.8, "amps": 1.4, "idle": [0.07, 0.17], "holds": 3.0, "class": "bus XL430", "basis": "measured", "copies": 1, "seen": 1, "also": ["XC430", "XC430-W240-T", "XC430-T240BB", "XC430-T240BB-T", "Dynamixel XC430"]},
    "XM430-W210": {"bus": "dynamixel", "torque": 3.0, "lift": 1.88, "speed": 8.1, "mass": 0.082, "size": [0.0285, 0.0465, 0.034], "volts": 12, "volts_max": 14.8, "amps": 2.3, "idle": [0.14, 0.2], "holds": 3.7, "class": "bus XL430", "basis": "measured", "copies": 1, "seen": 1, "also": ["XM430-W210-T", "XM430-W210-R"]},
    "XM430-W350": {"bus": "dynamixel", "torque": 4.1, "lift": 3.2, "speed": 4.8, "mass": 0.082, "size": [0.0285, 0.0465, 0.034], "volts": 12, "volts_max": 14.8, "amps": 2.3, "idle": [0.14, 0.18], "class": "bus XL430", "basis": "listed", "copies": 0, "seen": 3, "also": ["XM430", "XM430-W350-T", "XM430-W350-R", "Dynamixel XM430"]},
    "MX-28": {"bus": "dynamixel", "torque": 2.5, "lift": 1.44, "speed": 5.8, "mass": 0.077, "size": [0.0356, 0.0506, 0.0355], "volts": 12, "volts_max": 14.8, "amps": 1.4, "idle": [0.17, 0.25], "class": "bus MX-28", "basis": "listed", "copies": 0, "seen": 2, "also": ["MX-28T", "MX-28R", "MX-28AT", "MX-28AR", "Dynamixel MX-28"]},
    "MX-64": {"bus": "dynamixel", "torque": 6.0, "lift": 3.9, "speed": 6.6, "mass": 0.135, "size": [0.0402, 0.0611, 0.041], "volts": 12, "volts_max": 14.8, "amps": 4.1, "idle": [0.13, 0.23], "class": "bus MX-64", "basis": "estimate", "copies": 0, "seen": 3, "also": ["MX-64T", "MX-64R", "MX-64AT", "MX-64AR", "Dynamixel MX-64"]},
    "KRS-2552RHV": {"bus": "kondo", "torque": 1.373, "speed": 7.5, "mass": 0.0415, "size": [0.041, 0.021, 0.0305], "volts": 11.1, "volts_max": 12, "amps": 1.3, "class": "bus KRS-2500", "basis": "listed", "copies": 0, "seen": 0, "also": ["KRS-2552", "KRS-2552HV", "KRS-2552R HV", "Kondo KRS-2552RHV"]},
}
# end of servos.json
PACE, HEAT = 8.0, 14.0      # how much the search values speed, and cool motors
HOT = 0.33                  # a servo that averages more than about a third of its stall torque overheats
IDLE = dict(pwm=(.14, .36), bus=(.06, .14))     # share of its stall current that a servo draws without load, where nobody lists it
# Holding is not lifting: friction in the gears helps. A servo that holds the share x of the most it can lift takes from hold[0] * x to hold[1] * x of its stall current,
# by what others measured, and `rest` without load. The upper end counts: 1 is as if friction did not help at all, and some servos come close to it after they have lifted.
HOLD = dict(pwm=(.3, 1.0), bus=(.15, .7), rest=.01)
# The exam. Every number has its reason in validation/EXAM.md of the repository; the search never sees these worlds.
EXAM = dict(worlds=100, seconds=10.0, friction=(.5, 1.2), mass=.2, strength=(.7, 1.0), stiff=(5, 10), delay=3, noise=.01, tilt=.03,
            nudge=.2, nudge_time=(4.0, 7.0), nudge_lasts=.1,                 # m/s, s, s
            clean=.9, half=.5,                                               # share of worlds: below `clean` a problem, below `half` it does not walk
            warm=.36, hot=.50,                                               # average torque / stall torque: above `warm` a problem, above `hot` it does not walk
            slow=(.02, .1), still=(.01, .05),                                # m/s and body lengths/s: a problem, does not walk
            few=40, copies=(.45, .60), ladder=(.9, .8, .7, .6, .5, .4, .3), ladder_worlds=12,
            bump=.006, loads=(.1, .2, .3, .4, .5, .75, 1.0), load_worlds=16, load_check=48,
            no_grip=.1, grip=1.0, slippery=.3, grippy=1.2, weak=.7, stand_worlds=16, held=.75, risen=.85, level=.9,
            sunk=.003,                                                       # m that overlapping parts may sink deeper than drawn
            clash=.003,                                                      # m that parts of different legs, or a leg and the trunk, may be drawn into each other
            turns=2.0)                                                       # deg/s: who takes `turn` and turns less does not turn
PRINTED = 600.0             # kg/m3: a 3D-printed part, walls and infill, not solid plastic


class Problem(Exception):
    """Something the person or their agent can fix; printed without a traceback."""


class NoGraphics(Problem):
    """This computer cannot draw. Everything but pictures and video still works."""


# ------------------------------------------------------------------ robot.json -> MuJoCo model

def harmless(name, most=40):
    """A name out of somebody's file, where it must stay a name: not Python, C, HTML, a table, a command or a path."""
    return re.sub(r"[^\w .,'()+-]+", "-", str(name)).strip(" .-")[:most].rstrip(" .-")


def plain(name):
    return re.sub(r"[^a-z0-9]", "", str(name).lower())


def spellings():
    """Every way to write a known servo, without spaces and dashes -> its name in the table."""
    return {plain(x): name for name, s in SERVOS.items() for x in (name, *s["also"])}


def moves(s):
    """The torque a servo can move, N*m. Heat and current are counted against `torque`, which can be more."""
    return min(s.get("lift") or s["torque"], s["torque"])


def servo(ref):
    """Everything about a servo: a name from SERVOS in any spelling, your own numbers, or {name, test: "300 g at 4 cm"}: one that you measured."""
    if isinstance(ref, dict) and "test" in ref:
        s = servo(ref["name"])
        got, says = servo_test(ref["test"], s)
        mine = {k: v for k, v in s.items() if k != "lift"}
        mine.update(torque=got, listed=s["torque"], tested=says, basis="yours", copies=1)
        if moves(s) < s["torque"]:                 # a weak copy has less of both; a strong lift says nothing about heat
            mine.update(torque=max(got, s["torque"] * min(1, got / moves(s))), lift=got)
        if s.get("holds"):                         # a weak copy gives way sooner too
            mine["holds"] = s["holds"] * min(1, got / moves(s))
        return mine
    if isinstance(ref, dict):
        missing = {"torque", "speed", "mass"} - set(ref)
        if missing:
            raise Problem(f"custom servo needs {sorted(missing)} (N*m, rad/s, kg)")
        if not all(isinstance(ref[k], (int, float)) and ref[k] > 0 for k in ("torque", "speed", "mass", "lift", "volts", "volts_max", "amps", "holds", "rated", "listed") if k in ref):
            raise Problem("custom servo: torque, speed and mass must be numbers above 0 (N*m, rad/s, kg)")
        words = {k: harmless(v, 60) for k, v in ref.items() if isinstance(v, str)}           # they go into parts.md and into a command there
        return dict(dict(size=(.03, .02, .03), basis="yours"), **{**ref, **words, "name": words.get("name") or "custom"})
    name = spellings().get(plain(ref))
    if name:
        return dict(name=name, **SERVOS[name])
    raise Problem(f"unknown servo {ref!r}. Known: {', '.join(SERVOS)}; or give "
                  '{"torque": N*m, "speed": rad/s, "mass": kg}')


KG_CM = .0980665            # N*m
LIFTED = r"([0-9.]+)\s*(g|kg|oz|lb)\s*(?:at|@|x)\s*([0-9.]+)\s*(mm|cm|m|in)(?![a-z])"
FILLER = ("servo", "servos", "kit", "digital", "analog", "motor", "motors", "metal", "gear", "x", "pcs")      # words around a name that say nothing about it
STRENGTH = r"(?:^|[^a-z0-9_.])([0-9]+(?:\.[0-9]+)?)\s*(kg|n[\s*.-]*cm|n[\s*.-]*m|oz)"
BASIS = dict(measured="measured", similar="measured on a similar one", estimate="our estimate, nobody's test found", listed="listed only, nobody's test found", yours="your number")


def lifted(m):
    """A match of LIFTED -> N*m, or None if it is no number."""
    try:
        return 9.81 * float(m[1]) * dict(g=.001, kg=1, oz=.02835, lb=.4536)[m[2]] * float(m[3]) * dict(mm=.001, cm=.01, m=1, **{"in": .0254})[m[4]]
    except (TypeError, ValueError):
        return None


def like(torque, **own):
    """A servo of which only the torque is known. Speed, weight, size and volts are borrowed from the known PWM servo nearest in strength: an estimate."""
    near = min((n for n, s in SERVOS.items() if "bus" not in s and s["basis"] != "estimate"), key=lambda n: abs(math.log(SERVOS[n]["torque"] / torque)))
    s = SERVOS[near]
    return near, dict(own, torque=round(torque, 4), speed=s["speed"], mass=s["mass"], size=s["size"], volts=s["volts"])


def find_servo(text):
    """What somebody types into a search field: "mg 996r", "20kg", "1.9 Nm", "600 g at 10 cm", "MG996R 600 g at 10 cm". Returns hits, the best first:
    {name, servo, why, says}. `servo` can stand in robot.json as it is. why: "name": this one. "like": the text is a part of its name. "below": a known one,
    the nearest that is not stronger than the number. "number": a servo of just that strength. "test": the person's own, by what it lifted."""
    text = str(text).lower().replace(",", ".")
    test, kg = re.search(LIFTED, text), lambda torque: f"{torque / KG_CM:.1f} kg cm"
    words, names = re.findall(r"[a-z0-9]+", text.replace(test[0], " ") if test else text), spellings()
    hit = lambda name, why: dict(name=name, servo=name, why=why, says=f"{kg(moves(SERVOS[name]))}, {BASIS[SERVOS[name]['basis']]}")
    keys = ["".join(words[i:j]) for i in range(len(words)) for j in range(i + 1, min(i + 4, len(words)) + 1)]
    key = max((k for k in keys if k in names), key=len, default=None)
    if key and test:
        return [dict(name=names[key], servo=dict(name=names[key], test=test[0]), why="test", says=servo_test(test[0], servo(names[key]))[1])]
    parts_of = lambda key: [n for n in SERVOS if any(key in k for k, x in names.items() if x == n)]
    if key:
        return [hit(names[key], "name")] + [hit(n, "like") for n in parts_of(plain(names[key])) if n != names[key]]
    if test:
        torque = lifted(test)
        if not torque:
            return []
        near, own = like(torque, name="My servo", basis="yours")
        return [dict(name="My servo", servo=own, why="test", says=f"{kg(torque)}, your measurement. Speed and weight are an estimate, borrowed from the {near}.")]
    m = re.search(STRENGTH, text) or re.fullmatch(r"\s*([0-9]{1,2}(?:\.[0-9]+)?)()\s*", text)
    if m:
        torque = float(m[1]) * {"kg": KG_CM, "": KG_CM, "nm": 1, "ncm": .01, "oz": .0070616}[plain(m[2])]
        if not .001 < torque < 50:
            return []
        below = sorted((n for n, s in SERVOS.items() if moves(s) <= torque * 1.001), key=lambda n: -moves(SERVOS[n]))[:3]
        name = f"{round(torque / KG_CM, 1):g} kg cm servo"
        near, own = like(torque, name=name, basis="listed")
        return [hit(n, "below") for n in below] + [dict(name=name, servo=own, why="number", says="The number as you typed it. Sellers are often too kind: in a test of 16 servos the middle one gave 74% of its listing. "
                                                                                             f"Speed and weight are an estimate, borrowed from the {near}.")]
    for part in ("".join(words), "".join(x for x in words if x not in FILLER)):
        if len(part) > 1 and parts_of(part):
            return [hit(n, "like") for n in parts_of(part)]
    return []


SPEED = r"([0-9]+(?:\.[0-9]+)?|\.[0-9]+)\s*(rad\s*/\s*s|rpm|(?:s|sec|seconds?)\s*(?:/|per)\s*60)"
VARIANT = ("hs", "hv", "pro", "plus", "mini", "max", "ii", "v2", "v3")      # behind a name with a space these mean another servo; behind a dash almost everything does
SAME = r"(?:180|270|360)(?:deg\w*)?|mg|\d+g|\d+pcs"                           # except these


def own_numbers(text):
    """"ST3215-HS 20 kg cm, 11.1 rad/s, 68 g, 12 V, 2.7 A" -> a servo as its data sheet has it, or None if strength and speed are not both there."""
    t = str(text).lower().replace(",", ".")
    force, fast = re.search(STRENGTH, t), re.search(SPEED, t)
    if not force or not fast:
        return None
    unit = plain(force[2])
    torque = float(force[1]) * (KG_CM if unit == "kg" else 1 if unit == "nm" else .01 if unit == "ncm" else .0070616)
    speed = float(fast[1]) * (1 if fast[2].startswith("rad") else math.pi / 30) if not fast[2].startswith("s") else math.pi / 3 / max(float(fast[1]), 1e-6)
    if not (.001 < torque < 50 and .1 < speed < 200):
        raise Problem(f"servo {text!r}: {torque:.3g} N*m and {speed:.3g} rad/s are hard to believe. Write it like \"20 kg cm, 11.1 rad/s, 68 g\"")
    number = lambda unit: next((float(m[1]) for m in re.finditer(r"([0-9]+(?:\.[0-9]+)?)\s*" + unit + r"(?![a-z])", t) if m.start() != force.start(1)), None)
    near, s = like(torque)
    span = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*(?:-|to)\s*([0-9]+(?:\.[0-9]+)?)\s*v(?![a-z])", t)                # "6-12.6 V": what it may get, not where it has its strength
    if span:
        t = t[:span.start()] + " " * len(span[0]) + t[span.end():]
    grams, volts, amps = number("g(?:rams?)?"), number("v(?:olts?)?"), number("a(?:mps?)?")
    volts, vmax = volts or (float(span[2]) if span else None), span and float(span[2])
    name = re.sub(r"[\s,;:.(]+$", "", str(text)[:min([force.start(1), fast.start()] + ([span.start()] if span else []))]).strip() or f"{round(torque / KG_CM, 1):g} kg cm servo"
    guessed = [what for what, x in (("weight", grams), ("volts", volts), ("stall current", amps)) if not x]
    bus = next((x["bus"] for k, n in spellings().items() for x in [SERVOS[n]] if len(k) > 4 and k in plain(name) and x.get("bus")), "other" if re.search(r"\b(?:bus|serial)\b", t) else None)
    return dict(name=name, torque=round(torque, 4), speed=round(speed, 3), mass=grams / 1000 if grams else s["mass"], size=s["size"], volts=volts or s["volts"], basis="yours",
                **({"amps": amps} if amps else {}), **({"volts_max": vmax} if vmax else {}), **({"bus": bus} if bus else {}), **({"guessed": f"{', '.join(guessed)} borrowed from the {near}"} if guessed else {}))


def given(s):
    """(strength that somebody gave for a servo of our table, what the table has, its name there), N*m, if they are more than 10% apart. Else None."""
    name = bought(s)
    known = next((h["name"] for h in find_servo(name) if h["why"] == "name"), None) if not s.get("tested") and not another(name) else None
    if not known:
        return None
    theirs, ours = moves(s) / math.prod(s.get("gear") or [1]), moves(SERVOS[known])
    return (theirs, ours, known) if abs(theirs / ours - 1) > .1 else None


def another(text):
    """(what was typed, the known servo that is a part of it): an ST3215-HS is not an ST3215. None if the name is known as it stands, or not at all."""
    names, t = spellings(), re.sub(LIFTED, " ", str(text).lower().replace(",", "."))
    if plain(t) in names:
        return None
    for word in re.finditer(r"[a-z0-9]+(?:[-_/.][a-z0-9]+)*", t):
        if plain(word[0]) in names:
            after = re.match(r"\s+([a-z0-9]+)\b", t[word.end():])
            if after and after[1] in VARIANT and plain(word[0] + after[1]) not in names:
                return word[0].upper() + after[0].upper(), names[plain(word[0])]
            return None
        bits = re.split(r"[-_/.]", word[0])
        for k in range(len(bits) - 1, 0, -1):
            known = names.get("".join(bits[:k]))
            if known and not re.fullmatch(SAME, bits[k]) and bits[k] not in names:
                return word[0].upper(), known
    return None


GEAR = .9                   # what a gear or belt behind a servo lets through, if nobody says it: our estimate


def geared(ref):
    """One entry of --servos: a name, own numbers, or a dict of these with `ratio`: how many turns of the servo make one turn of the joint."""
    if not isinstance(ref, dict):
        return servo(servo_from_text(ref))
    core = {k: v for k, v in ref.items() if k not in ("ratio", "efficiency")}
    if "name" in core and not {"torque", "speed", "test"} & set(core):
        s = servo(servo_from_text(core.pop("name")))
        if set(core) - {"mass", "volts", "amps", "volts_max", "lift", "holds"}:
            raise Problem(f"a servo in --servos: unknown {sorted(core)}. It takes a name, or torque (N*m), speed (rad/s) and mass (kg), and ratio")
        s = dict(s, **core)
    else:
        s = servo(core)
    k, eff = ref.get("ratio", 1), ref.get("efficiency", GEAR)
    if not isinstance(k, (int, float)) or isinstance(k, bool) or not .05 < k < 50 or not isinstance(eff, (int, float)) or not 0 < eff <= 1:
        raise Problem(f"ratio {k!r}, efficiency {eff!r}: ratio 2 means that the servo turns twice for one turn of the joint; efficiency is at most 1")
    if k == 1:
        return s
    out = dict(s, name=f"{s['name']} {k:g}:1", speed=s["speed"] / k, gear=[k, eff], amps=stall_amps(s)[0], volts_max=volts_limit(s)["volts"] if s.get("volts") else None)
    out.update({x: s[x] * k * eff for x in ("torque", "lift", "holds") if s.get(x)})
    return {a: b for a, b in out.items() if b is not None}


def each_servo(path):
    """--servos FILE.json: {joint: servo}. "*_knee" stands for all joints with such a name, "*" for the rest."""
    try:
        d = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as e:
        raise Problem(f"{path}: cannot read it: {e}. It should say for each joint which servo is in it: {{\"FL_hip\": \"MG996R\", \"*_knee\": {{\"name\": \"MG996R\", \"ratio\": 2}}}}")
    if not isinstance(d, dict) or not d:
        raise Problem(f"{path}: should be {{joint: servo}}")
    return dict(each=d)


def servo_of(each, joint):
    """The servo of this joint in `each`: the exact name first, then the first pattern that fits."""
    key = joint if joint in each else next((k for k in each if fnmatch.fnmatchcase(joint, k)), None)
    if key is None:
        return None
    try:
        return geared(each[key])
    except Problem as e:
        raise Problem(f"--servos, {key!r}: {e}")


def stall_amps(s):
    """Stall current, and whether it is only an estimate. Known servos turn 41-76% of volts x stall amps into (stall torque x no-load
    speed). Without a figure take 55%. A listing that promises more than 85% cannot be right: then the current is raised to that."""
    if not s.get("volts"):
        return s.get("amps"), not s.get("amps")
    work = s.get("listed", s["torque"]) * s["speed"] / s["volts"]          # a weak copy does not draw less
    if not s.get("amps"):
        return work / .55, True
    return max(float(s["amps"]), work / .85), work / .85 > s["amps"]


def idle_share(s):
    """Least and most current without load, as shares of the stall current."""
    if s.get("idle"):
        return tuple(i / stall_amps(s)[0] for i in s["idle"])
    return IDLE["bus" if s.get("bus") else "pwm"]


def servo_test(text, known):
    """'300 g at 4 cm' -> torque in N*m, and what it means next to the number for this servo."""
    got, want = lifted(re.fullmatch(r"\s*" + LIFTED + r"\s*", str(text).lower().replace(",", "."))), moves(known)
    if got is None:
        raise Problem(f'servo test {text!r}: write what it lifted and how far from the shaft, like "300 g at 4 cm"')
    share = got / want
    facts = f"{text} is {got:.2f} N*m, {share:.0%} of the {want:.2f} N*m that itwalks counts for the {known['name']}"
    if not .1 <= share <= 1.6:
        raise Problem(f"servo test: {facts}. That is hard to believe. Check grams against kilograms, the distance (from the middle of the shaft), and the name of the servo")
    return got, "Servo test: " + facts + (
        ". As good as expected." if share >= .9 else
        ". Weaker than expected, as many copies are; everything here is computed with what you measured." if share >= .6 else
        ". Far below that: a bad copy, a supply that sags, or a different servo. Test a second one before you build with them.") + (
        f" More is normal at a higher voltage than {known['volts']:g} V." if share > 1.1 and known.get("volts") else "")


def rgba(c, default=(.85, .85, .87)):
    if c is None:
        return [*default, 1]
    if isinstance(c, str) and c.startswith("#") and len(c) == 7:
        return [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1]
    raise Problem(f"color must look like #rrggbb, got {c!r}")


AXES = {"roll": (1, 0, 0), "pitch": (0, 1, 0), "yaw": (0, 0, 1), "x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}
TRAVEL = {"forward": 0, "left": -90, "right": 90, "backward": 180}
G = mujoco.mjtGeom
SHAPES = {"box": G.mjGEOM_BOX, "sphere": G.mjGEOM_SPHERE, "capsule": G.mjGEOM_CAPSULE,
          "cylinder": G.mjGEOM_CYLINDER, "ellipsoid": G.mjGEOM_ELLIPSOID}


def vec(v, what, n=3):
    if not (isinstance(v, (list, tuple)) and len(v) == n and all(isinstance(x, (int, float)) for x in v)):
        raise Problem(f"{what} must be {n} numbers in meters, got {v!r}")
    return np.array(v, float)


SHAPE = {"shape", "size", "at", "rotate", "radius", "length", "width", "from", "to", "mass", "density", "color", "ghost", "name", "about"}
LIMB = {"name", "links", "mirror", "on", "at", "color", "servo", "about"}
LINK = SHAPE | {"axis", "range", "servo", "foot", "extra"}


def known_keys(d, allowed, where):
    """A misspelled `mass` would otherwise be a wrong robot with a right verdict."""
    if not isinstance(d, dict):
        raise Problem(f"{where}: expected {{...}}, got {d!r}")
    if set(d) - allowed:
        raise Problem(f"{where}: unknown key(s) {sorted(set(d) - allowed)}; it can have {sorted(allowed)}")
    for k in ("mirror", "ghost"):
        if not isinstance(d.get(k, False), bool):
            raise Problem(f"{where}: {k} must be true or false without quotes, got {d[k]!r}")


def add_shape(body, s, where, color, flip=1.0, collide=True):
    """One solid. Sizes are full lengths in meters; a capsule/cylinder may run `from` -> `to`."""
    kind = s.get("shape", "capsule" if "to" in s else "box")
    if kind not in SHAPES:
        raise Problem(f"{where}: unknown shape {kind!r}. Known: {', '.join(SHAPES)}")
    g = body.add_geom(type=SHAPES[kind], rgba=rgba(s.get("color"), color[:3]))
    m = np.array([1, flip, 1.0])
    if "to" in s:
        a, b = vec(s.get("from", [0, 0, 0]), where) * m, vec(s["to"], where) * m
        if np.linalg.norm(b - a) < 1e-4:
            raise Problem(f"{where}: `from` and `to` are the same point")
        r = float(s.get("radius", .01))
        if kind == "box":
            d = b - a
            w = s.get("width", 2 * r)
            g.pos, g.size = (a + b) / 2, [w / 2, r, np.linalg.norm(d) / 2]
            q = np.zeros(4)
            mujoco.mju_quatZ2Vec(q, d / np.linalg.norm(d))
            g.quat = q
        else:
            g.fromto, g.size = [*a, *b], [r, 0, 0]
    else:
        g.pos = vec(s.get("at", [0, 0, 0]), where) * m
        if kind == "sphere":
            g.size = [float(s.get("radius", .02)), 0, 0]
        elif kind in ("capsule", "cylinder"):
            g.size = [float(s.get("radius", .01)), float(s.get("length", .05)) / 2, 0]
        else:
            g.size = vec(s.get("size"), f"{where} size") / 2
        if "rotate" in s:
            e = np.radians(vec(s["rotate"], f"{where} rotate")) * [flip, 1, flip]
            q = np.zeros(4)
            mujoco.mju_euler2Quat(q, e, "XYZ")
            g.quat = q
    if "mass" in s:
        g.mass = float(s["mass"])
    else:
        g.density = float(s.get("density", PRINTED))
    if not collide or s.get("ghost"):
        g.contype = g.conaffinity = 0
        g.group = 1
        if "mass" not in s:
            g.density = 50
    else:
        g.contype, g.conaffinity = 1, 0
    return g


def add_servo(parent, pos, sv, axis):
    """The servo sits in the parent part, at the joint."""
    g = parent.add_geom(type=G.mjGEOM_BOX, pos=pos, size=np.array(sv["size"]) / 2, mass=sv["mass"],
                        rgba=[.13, .14, .17, 1], contype=0, conaffinity=0, group=1)
    if abs(axis[1]) < .5:                     # keep the long side in the plane of the limb
        q = np.zeros(4)
        mujoco.mju_axisAngle2Quat(q, np.array([0, 0, 1.0]), math.pi / 2)
        g.quat = q


def build_spec(robot):
    """robot.json -> MjSpec. Every part is written in the robot's own frame, in its standing pose:
    x forward, y left, z up. No part has a rotated frame, so there is none to get wrong."""
    known = {"name", "servo", "body", "limbs", "color", "travel", "about"}
    if set(robot) - known:
        raise Problem(f"unknown key(s) {sorted(set(robot) - known)}; a robot has {sorted(known)}")
    if not robot.get("body") or not robot.get("limbs"):
        raise Problem("a robot needs `body` (list of shapes) and `limbs` (list)")
    color = rgba(robot.get("color"), (.93, .45, .22))
    dflt = robot.get("servo", "MG996R")
    s = mujoco.MjSpec()
    s.compiler.degree = False
    s.modelname = robot.get("name", "robot")
    root = s.worldbody.add_body(name="base")
    if robot.get("travel", "forward") not in TRAVEL:
        raise Problem(f"travel must be one of {', '.join(TRAVEL)}")
    yaw = math.radians(TRAVEL[robot.get("travel", "forward")])
    root.quat = [math.cos(yaw / 2), 0, 0, math.sin(yaw / 2)]
    root.add_freejoint(name="free")
    for i, sh in enumerate(robot["body"]):
        known_keys(sh, SHAPE, f"body[{i}]")
        add_shape(root, sh, f"body[{i}]", color)
    bodies, meta = {}, []
    for li, limb in enumerate(robot["limbs"]):
        known_keys(limb, LIMB, f"limbs[{li}]")
        name = limb.get("name", f"limb{li}")
        links = limb.get("links")
        if not links:
            raise Problem(f"limb {name!r} needs `links`")
        for side, flip in (("L", 1.0), ("R", -1.0)) if limb.get("mirror") else (("", 1.0),):
            on = limb.get("on")
            parent, pname = root, "base"
            if on:
                pname = on if on in bodies else on + (side and "_" + side)
                if pname not in bodies:
                    raise Problem(f"limb {name!r} sits on {on!r}, which is not an earlier link. "
                                  f"Links so far: {', '.join(bodies) or 'none'}")
                parent = bodies[pname]
            pos = vec(limb.get("at", [0, 0, 0]), f"limb {name} at") * [1, flip, 1]
            col = rgba(limb.get("color"), color[:3])
            for k, ln in enumerate(links):
                where = f"limb {name} link {k}"
                known_keys(ln, LINK, where)
                ax = ln.get("axis", "pitch")
                ax = np.array(AXES[ax] if isinstance(ax, str) and ax in AXES else vec(ax, f"{where} axis"), float)
                if np.linalg.norm(ax) < 1e-6:
                    raise Problem(f"{where}: axis must not be [0, 0, 0]")
                ax = ax / np.linalg.norm(ax) * ([-1, 1, -1] if flip < 0 else [1, 1, 1])
                sv = servo(ln.get("servo", limb.get("servo", dflt)))
                add_servo(parent, pos, sv, ax)
                bname = f"{name}{k}" + (side and "_" + side)
                if bname in bodies:
                    raise Problem(f"two limbs are named {name!r}; give each its own name")
                b = parent.add_body(name=bname, pos=pos)
                rng = ln.get("range", [-60, 60])
                rng = np.radians(vec(rng, f"{where} range (degrees)", 2))
                if not rng[0] <= 0 <= rng[1]:
                    raise Problem(f"{where}: range must include 0, the pose as drawn")
                b.add_joint(name=bname, axis=ax, range=rng, limited=1)
                if "to" in ln:
                    add_shape(b, {**ln, "shape": ln.get("shape", "capsule"), "color": ln.get("color")}, where, col, flip)
                    pos = vec(ln["to"], f"{where} to") * [1, flip, 1]
                else:
                    pos = np.zeros(3)
                for sh in ln.get("extra", []) + ([ln["foot"]] if "foot" in ln else []):
                    known_keys(sh, SHAPE, f"{where} foot or extra")
                    sh = dict(sh)
                    if "at" not in sh and "to" not in sh:
                        sh["at"] = list(pos * [1, flip, 1])
                    add_shape(b, sh, f"{where} extra", col, flip)
                if "to" not in ln and not ln.get("extra") and "foot" not in ln:
                    # two servos stacked at one point: a bracket
                    b.add_geom(type=G.mjGEOM_SPHERE, size=[.008, 0, 0], mass=.005, contype=0, conaffinity=0,
                               group=1, rgba=[.13, .14, .17, 1])
                bodies[bname], parent = b, b
                meta.append((bname, sv))
    return s, dict(meta), (0, 2)


def import_spec(path, sv, facts=None):
    """Any legged MJCF or URDF: keep its shape and mass, give its joints servos. facts: a dict to fill with what the exam of
    somebody else's robot has to know; the file's own physics is then replaced too, and the drives are kept if `sv` is None.
    Also returns what the person should know (notes) and what the simulation does not take from the file (doubts), in words, and parts without grip."""
    s = mujoco.MjSpec.from_file(str(path))
    s.compiler.fusestatic = False       # a URDF's trunk would otherwise be glued to the world
    s.compiler.discardvisual = False
    for kind, things in (("body", s.bodies[1:]), ("joint", s.joints)):       # files may leave names out
        taken = {x.name for x in things}
        for i, x in enumerate(things):
            x.name = x.name or (f"unnamed_{kind}{i}" if f"{kind}{i}" in taken else f"{kind}{i}")
    probe = s.compile()
    each = sv["each"] if sv and "each" in sv else None
    home = {}
    key = next((k for k in s.keys if k.name in ("home", "stand", "standing")), None) or (list(s.keys) or [None])[0]
    if key is not None and len(key.qpos) == probe.nq:
        for j in range(probe.njnt):
            if probe.jnt_type[j] in (2, 3):
                home[probe.joint(j).name] = float(key.qpos[probe.jnt_qposadr[j]])
    tops = [b for b in s.worldbody.bodies]
    if not tops:
        raise Problem(f"{path}: no moving parts. A URDF whose links are all fixed cannot walk")
    root = max(tops, key=lambda b: (sum(j.type == mujoco.mjtJoint.mjJNT_HINGE for j in b.find_all("joint")), probe.body_subtreemass[probe.body(b.name).id]))
    if not any(j.type == mujoco.mjtJoint.mjJNT_FREE for j in root.joints):
        root.add_freejoint(name="free")
        if facts is not None:
            probe = s.compile()
    if probe.body_mass[probe.body(root.name).id] == 0:   # base_footprint and the like: an empty link that carries the real trunk
        s.compiler.fusestatic = True
    for g in [*s.worldbody.geoms, *s.lights]:            # our own floor and light
        s.delete(g)
    cleaned = neutral(s, probe, root, facts is not None)
    if facts is not None:
        facts.update(probe=probe, notes=cleaned)
    act, notes, doubts, one_way, idle = {}, [] if facts is not None else cleaned, [], [], []
    for i, a in enumerate(list(s.actuators)):            # by place: they need not have names
        if probe.actuator_trntype[i] == mujoco.mjtTrn.mjTRN_JOINT:
            lim = 0.0
            if probe.actuator_forcelimited[i]:
                lim = abs(probe.actuator_forcerange[i]).max()
            elif probe.actuator_ctrllimited[i] and probe.actuator_biastype[i] == 0:
                lim = abs(probe.actuator_ctrlrange[i] * probe.actuator_gainprm[i, 0]).max()
            act[probe.actuator_trnid[i, 0]] = lim * abs(probe.actuator_gear[i, 0])
            lo, hi = probe.actuator_forcerange[i] if probe.actuator_forcelimited[i] else probe.actuator_ctrlrange[i] if probe.actuator_biastype[i] == 0 else (0, 0)
            if max(-lo, hi) > 1.5 * min(-lo, hi):
                one_way.append(probe.joint(probe.actuator_trnid[i, 0]).name)
        s.delete(a)
    for sen in list(s.sensors):
        s.delete(sen)
    for g in s.geoms:                   # a robot.xml that this tool wrote: its floor, sky and marks come again below
        g.material = "" if g.material == "grid" else g.material
    ours = {"sky", "grid"} | {f"foot{i}" for i in range(99)}
    for x in [x for x in [*s.textures, *s.materials, *s.sites] if x.name in ours]:
        s.delete(x)
    meta = {}
    led = {e.name1: e.name2 for e in s.equalities if e.type == mujoco.mjtEq.mjEQ_JOINT and e.name1 and e.name2}         # a rod of a parallel link, `mimic` in a URDF: they follow
    for e in s.equalities:                                    # MuJoCo's soft default lets a light part sag by degrees under load; a rod or a gear does not
        if e.type == mujoco.mjtEq.mjEQ_JOINT:
            e.solref, e.solimp = [.01, 1], [.99, .999, .001, .5, 2]
    for k in list(s.keys):
        s.delete(k)
    for j in range(probe.njnt):
        if probe.jnt_type[j] != mujoco.mjtJoint.mjJNT_HINGE:
            continue
        lim = act.get(j, 0)
        if j not in act if act else probe.joint(j).name in led:             # a hinge without a motor stays one: a pin of a linkage, say
            idle.append(probe.joint(j).name)
            continue
        if probe.jnt_actfrclimited[j]:
            lim = abs(probe.jnt_actfrcrange[j]).max()
        if sv:
            one = servo_of(each, probe.joint(j).name) if each else sv
            if not one:
                raise Problem(f"--servos names no servo for the joint {probe.joint(j).name!r}. \"*\" stands for all that are not named")
            meta[probe.joint(j).name] = dict(one, keep_mass=True)
        elif lim:
            meta[probe.joint(j).name] = dict(name="from model", torque=float(lim), speed=None, mass=0, keep_mass=True)
            damp = probe.dof_damping[probe.jnt_dofadr[j]]
            if facts is not None and damp > 0:               # the usual way to write a motor's top speed
                meta[probe.joint(j).name]["speed"] = float(np.clip(lim / damp, 1, 60))
    slides = [probe.joint(j).name for j in range(probe.njnt) if probe.jnt_type[j] == mujoco.mjtJoint.mjJNT_SLIDE and (j in act if act else probe.joint(j).name not in led)]
    if slides:
        doubts.append(f"{len(slides)} joint{'s' * (len(slides) > 1)} of the file slide{'s' * (len(slides) == 1)} instead of turning ({', '.join(harmless(x) for x in slides[:4])}). itwalks only knows servos that turn, so here nothing drives "
                      f"{'them' if len(slides) > 1 else 'it'}: do not trust this result. Fix the part in the file, or let a servo turn it.")
    if not meta:
        raise Problem(f"{path}: no torque limits in the file. Say which servo it uses, e.g. --servo STS3215")
    if idle:
        after, free = [f"{n} follows {led[n]}" for n in idle if n in led], [n for n in idle if n not in led]
        some = lambda x: ", ".join(x[:4]) + (", ..." if len(x) > 4 else "")
        notes.append(f"{len(idle)} joint{'s have' if len(idle) > 1 else ' has'} no motor and get{'s' * (len(idle) == 1)} no servo: {some(after + [n + ' turns freely' for n in free])}.")
    lost = [k for k in each or {} if not any(k == n or fnmatch.fnmatchcase(n, k) for n in meta)]
    if lost:
        raise Problem(f"--servos names {', '.join(lost)}, but the file has no such joint. It has {', '.join(meta)}")
    if sv:
        kinds = {x["name"]: x for x in meta.values()}
        notes += left_out(probe, probe.body(root.name).id, meta)
        notes += [f"{n}: {x['guessed']}." for n, x in kinds.items() if x.get("guessed")]
    else:
        if one_way:
            doubts.append(f"In the file {len(one_way)} of {len(meta)} motors are stronger one way than the other ({', '.join(one_way[:4])}), but they were simulated equally strong both ways. Do not trust this result.")
        fast = {}
        if Path(path).suffix.lower() == ".urdf":         # MuJoCo skips the speed limits of a URDF
            fast = urdf_speeds(path)
        for n, x in meta.items():
            x["speed"] = fast.get(n) or x["speed"]
        known = [x["speed"] for x in meta.values() if x["speed"]]
        if known:
            notes.append(f"Motor speeds come from the file: {'' if min(known) == max(known) else f'{min(known):.3g} to '}{max(known):.3g} rad/s. If those were only filled in, name the servo with --servo.")
        if len(known) < len(meta):
            notes.append(f"The file gives no speed for {len(meta) - len(known)} of {len(meta)} motors: 20 rad/s without load is assumed.")
    # a part decides about its friction only if it outranks the floor; otherwise the larger value of the two counts, as here
    mu = {probe.body(probe.geom_bodyid[g]).name: 0.0 if probe.geom_condim[g] == 1 else float(probe.geom_friction[g, 0]) for g in range(probe.ngeom) if probe.geom_priority[g] > 0}
    return s, meta, home, (notes, doubts, {b: v for b, v in mu.items() if v < EXAM["friction"][0]})


def left_out(m, root, servos):
    """Did somebody forget the weight of the servos in the file? Of the servos of a leg at most one can sit in the trunk; the others hang on the leg, which then weighs more than they do."""
    legs = {}
    for n in servos:
        b = int(m.jnt_bodyid[m.joint(n).id])
        while m.body_parentid[b] not in (0, root):
            b = int(m.body_parentid[b])
        legs.setdefault(b, []).append(servos[n]["mass"])
    grams = lambda x: f"{x * 1000:.0f} g"
    for b, x in legs.items():
        if b != root and m.body_subtreemass[b] < .95 * (sum(x) - max(x)):
            part = re.sub(r"[^\w .-]+", "-", m.body(b).name)[:40]
            return [f"The file seems to leave out the weight of the servos: everything on {part} weighs {grams(m.body_subtreemass[b])}, but {len(x) - 1} of its {len(x)} servos alone weigh {grams(sum(x) - max(x))}. "
                    "Add each servo to the part that it is screwed to. If they all sit in the trunk, this is right."]
    total, all_ = float(m.body_subtreemass[root]), sum(s["mass"] for s in servos.values())
    if all_ <= total < 1.15 * all_:
        return [f"The servos alone weigh {grams(all_)} of the {grams(total)} in the file. Are frame, battery and boards in it?"]
    return []


def urdf_speeds(path):
    return {j.get("name"): float(x.get("velocity") or 0) for j in ET.parse(path).iter("joint") for x in j.iter("limit")}


def unweighed(path):
    """Moving parts of somebody else's file that have no weight in it. MuJoCo then weighs their shapes as if they were solid plastic, or leaves them at nothing."""
    try:
        root = ET.parse(path).getroot()
    except (OSError, ET.ParseError):
        return []
    if Path(path).suffix.lower() == ".urdf":
        light = {l.get("name") for l in root.iter("link") if not any(float(m.get("value") or 0) > 0 for m in l.iter("mass"))}
        up = {j.find("child").get("link"): (j.get("type"), j.find("parent").get("link")) for j in root.iter("joint") if j.find("child") is not None and j.find("parent") is not None}
        # a fixed link may leave its weight to the link that carries it (a sensor, a foot), and an empty base_footprint carries the trunk
        shapes = {l.get("name"): any(True for _ in l.iter("geometry")) for l in root.iter("link")}
        return [n for n in shapes if n in light and (up.get(n, ("fixed", 0))[0] != "fixed" or n not in up and shapes[n])]
    if any("density" in x.attrib or x.tag == "include" for x in root.iter()) or any(x.get("inertiafromgeom") == "true" and x.get("settotalmass") for x in root.iter("compiler")):
        return []
    weighs = {None}                                       # classes whose shapes have a mass

    def classes(d, name, on):
        on = on or any("mass" in g.attrib for g in d.findall("geom"))
        if on:
            weighs.add(d.get("class") or name)
        for x in d.findall("default"):
            classes(x, None, on)
    weighs.discard(None)
    for d in root.findall("default"):
        classes(d, "main", False)
    out = []

    def look(b, child):
        child = b.get("childclass") or child
        geoms = b.findall("geom")
        if b.find("inertial") is None and (b.find("joint") is not None or b.find("freejoint") is not None) and not any("mass" in g.attrib or g.get("class", child) in weighs for g in geoms):
            below = [x for x in b.findall("body") if x.find("joint") is None and x.find("freejoint") is None]       # welded to it: their weight counts
            if not any("mass" in g.attrib or g.get("class", child) in weighs for x in below for g in x.iter("geom")) and not any(x.find("inertial") is not None for x in below):
                out.append(b.get("name") or "a part without a name")
        for x in b.findall("body"):
            look(x, child)
    for w_ in root.findall("worldbody"):
        for b in w_.findall("body"):
            look(b, "main")
    return out


def weighed(robot):
    """Stops with a clear text if the weight in somebody else's file cannot be right: everything that follows is counted with it."""
    if max(robot.size, robot.height) > 3:
        raise Problem(f"It is {max(robot.size, robot.height):.0f} m large. Lengths are in meters: was one of them written in millimeters? For meshes: scale=\"0.001 0.001 0.001\"")
    if isinstance(robot.source, dict):
        return
    none = unweighed(robot.source)
    how = '<inertial><mass value="0.055"/>...</inertial>' if str(robot.source).lower().endswith(".urdf") else 'mass="0.055" on its shapes'
    if none:
        raise Problem(f"{robot.source}: {len(none)} moving part{'s have' if len(none) > 1 else ' has'} no weight: {', '.join(none[:6])}{', ...' if len(none) > 6 else ''}. MuJoCo would make one up from the shape, "
                      f"and the walk depends on it. Write it into the file, in kg, with the servos, screws and cells that sit on the part: {how}")
    servos = sum(s["mass"] for s in robot.servos.values())
    if robot.mass < servos:
        raise Problem(f"This robot cannot be built: the file weighs {robot.mass:.2f} kg, its {len(robot.servos)} servos alone weigh {servos:.2f} kg ({servo_list(robot)}). Put the servos' weight into the file, each on the part it is screwed to")


def with_servo(source, servo_name):
    """The robot.json with this servo in every joint."""
    r = json.loads(json.dumps(source))
    if spellings().get(plain(servo_name)) != spellings().get(plain(r.get("servo", "MG996R")), 0):
        r.pop("servo_test", None)                  # the test was made with the other servo
    r["servo"] = servo_name
    for l in r["limbs"]:
        l.pop("servo", None)
        for k in l.get("links", []):
            k.pop("servo", None)
    return r


def neutral(s, probe, root, touch=True):
    """Take out of somebody else's file everything that is not the robot: its gravity, its floor, its help. Returns what that was, in words."""
    notes, o, std = [], s.option, mujoco.MjSpec().option
    if np.abs(np.array(o.gravity) - std.gravity).max() > .01:
        notes.append(f"gravity {np.round(o.gravity, 2).tolist()} replaced by 9.81 straight down")
    if o.density or o.viscosity or np.any(o.wind) or o.disableflags or o.enableflags:
        notes.append("air, wind and switched-off physics reset")
    s.option = std
    if np.any(probe.body_gravcomp):
        notes.append(f"gravity compensation on {int((probe.body_gravcomp != 0).sum())} parts removed")
    for b in s.bodies:
        b.gravcomp = 0
    free = next(j for j in root.joints if j.type == mujoco.mjtJoint.mjJNT_FREE)
    if any(probe.dof_damping[probe.jnt_dofadr[j]] or probe.dof_frictionloss[probe.jnt_dofadr[j]] for j in range(probe.njnt) if probe.jnt_type[j] == 0):
        notes.append("damping between the trunk and thin air removed")
    free.damping, free.frictionloss, free.armature, free.stiffness = [0, 0, 0], 0, 0, [0, 0, 0]
    others = [b for b in s.worldbody.bodies if b.name != root.name]
    if others:
        notes.append(f"{len(others)} other thing(s) in the scene removed: " + ", ".join(harmless(b.name) or "unnamed" for b in others[:4]))
    held = [e for e in s.equalities if e.type in (mujoco.mjtEq.mjEQ_CONNECT, mujoco.mjtEq.mjEQ_WELD) and
            any(n in ("", "world") or any(n == b.name for b in others) for n in (e.name1, e.name2))]
    if held:
        notes.append(f"{len(held)} constraint(s) that hold the robot to the world removed")
    here = probe.body_rootid == probe.body(root.name).id
    on = {int(getattr(mujoco.mjtWrap, f"mjWRAP_{k}", -1)): x for k, x in (("JOINT", probe.jnt_bodyid), ("SITE", probe.site_bodyid), *((k, probe.geom_bodyid) for k in ("SPHERE", "CYLINDER", "SPOOL")))}
    ends = [[on[int(k)][o] for k, o in zip(probe.wrap_type[a:a + n], probe.wrap_objid[a:a + n]) if int(k) in on] for a, n in zip(probe.tendon_adr, probe.tendon_num)]         # the parts that each tendon runs over
    ropes = [t for t, parts_ in zip(s.tendons, ends) if not here[parts_].all()]
    pulled = sum(bool(np.any(t.stiffness)) for t in s.tendons if t not in ropes)
    if ropes:
        notes.append(f"{len(ropes)} tendon(s) between the robot and the world removed")
        held += [e for e in s.equalities if e.type == mujoco.mjtEq.mjEQ_TENDON and {e.name1, e.name2} & {t.name for t in ropes}]
    for x in held + list(s.pairs) + ropes + others:          # a contact pair brings its own friction
        s.delete(x)
    for g in s.geoms if touch else ():
        g.margin, g.gap, g.solref, g.solimp = 0, 0, [.02, 1], [.9, .95, .001, .5, 2]
    springs = [j for j in range(probe.njnt) if probe.jnt_type[j] > 0 and probe.jnt_stiffness[j].any()]
    if springs:
        notes.append(f"kept: springs in {len(springs)} joint(s). They must be in the real robot too")
    if pulled:
        notes.append(f"kept: springs in {pulled} tendon(s). They must be in the real robot too")
    return notes


def coupled(m):
    """Joints that follow another one through the file (`<equality><joint/>`, `mimic`), leaders first: (follower, leader, polynomial). MuJoCo pulls them along while it
    simulates; whoever sets angles without it has to do the same, see `linked` and `chained`."""
    known, out = set(m.actuator_trnid[:, 0].tolist()), []

    def way(a, b, c):                                        # written the other way round: the motor sits on the first one
        return (b, a, np.array([-c[0] / c[1], 1 / c[1], 0, 0, 0])) if a in known and b not in known and c[1] and not c[2:].any() else (a, b, c)
    todo = [way(int(m.eq_obj1id[e]), int(m.eq_obj2id[e]), m.eq_data[e, :5]) for e in range(m.neq) if m.eq_type[e] == mujoco.mjtEq.mjEQ_JOINT and m.eq_active0[e] and m.eq_obj2id[e] >= 0]
    todo = [x for x in todo if x[0] not in known]
    while todo:
        x = next((x for x in todo if x[1] in known), todo[0])
        todo.remove(x)
        known.add(x[0])
        out.append(x)
    return out


def linked(m, q):
    """Joint angles (the last axis like qpos) with every joint that follows another one where that one takes it. Changes q and returns it."""
    for a, b, c in coupled(m):
        a, b = m.jnt_qposadr[a], m.jnt_qposadr[b]
        q[..., a] = m.qpos0[a] + np.polynomial.polynomial.polyval(q[..., b] - m.qpos0[b], c)
    return q


def chained(m, J, q):
    """A Jacobian (the last axis like qvel) in which a joint also moves what follows it. Changes J and returns it."""
    for a, b, c in reversed(coupled(m)):
        x = q[m.jnt_qposadr[b]] - m.qpos0[m.jnt_qposadr[b]]
        J[..., m.jnt_dofadr[b]] += J[..., m.jnt_dofadr[a]] * (c[1:] @ (np.arange(1, 5) * x ** np.arange(4)))
    return J


SIDEWAYS = ("Nearly all joints turn around the x axis, so the legs swing sideways: this robot seems to be drawn along y, and here it has to walk along +x. "
            "Turn it: quat=\"0.7071 0 0 -0.7071\" on its trunk makes +y its front.")


def sideways(robot):
    """Are its legs made to walk along y? Then nearly all of them turn around x, and no hip that turns around the upright axis swings a foot forward, as in a hexapod."""
    d = mujoco.MjData(robot.model)
    d.qpos[:] = robot.home
    mujoco.mj_kinematics(robot.model, d)
    x, _, z = (np.abs(d.xaxis[robot.joint]) > .8).sum(0)
    return x > .6 * robot.nu and z < len(robot.feet) / 2


class Robot:
    """A compiled robot, its standing pose, and what is known about its joints."""

    supply = fed = None         # what feeds it, as somebody typed it; and what share of its strength each servo then has: [with a poor supply, with a good one]

    def __init__(self, source, terrain="flat", servo_name=None, foreign=False):
        """foreign: somebody else's file with its own controller, for `exam`. Nothing about its pose is changed.
        servo_name: for every joint, or for a file {"each": {joint: servo}}."""
        self.source, self.terrain, self.max_load = source, terrain, HOT
        self.facts, self.servo_name = {} if foreign else None, servo_name
        self.notes, self.doubts, slick = [], [], {}       # about an imported file, in words. A doubt also goes into the verdict
        home = {}
        if isinstance(source, dict):
            r = with_servo(source, servo_name) if servo_name else json.loads(json.dumps(source))
            test = r.pop("servo_test", None)
            if test:
                r["servo"] = {"name": r.get("servo", "MG996R"), "test": test}
            self.name = r.get("name", "robot")
            self.spec, self.servos, _ = build_spec(r)
        else:
            self.name = Path(source).stem
            self.spec, self.servos, home, (self.notes, self.doubts, slick) = import_spec(source, servo_name if isinstance(servo_name, dict) and "each" in servo_name else servo(servo_name) if servo_name else None, self.facts)
        self.name = harmless(self.name) or "robot"      # it goes into file names, into a comment of the sketch and into controller.py
        for j in {*self.servos, *(x.name for x in self.spec.joints)}:       # they must stay as they are: a controller calls them by name. But they go into programs, tables and pages too
            if re.search(r"[^\w .,:/()+#=@-]", j) or len(j) > 80:
                raise Problem(f"the joint {j[:80]!r} cannot keep this name, because it goes into programs. Letters, digits, spaces and _ - + . , : / ( ) # = @ are fine. Rename it in the file, and in its controller")
        # degrees of free play in every servo: hobby gears have some; a robot that comes with its own motors, little
        self.play = 0.5 if any(v["name"] == "from model" for v in self.servos.values()) else 2.0
        self._finish(home)
        if not isinstance(source, dict):
            if sideways(self):
                self.notes.append(SIDEWAYS)
            big = [m.mesh(i).name for m in [self.model] for i in range(m.nmesh) if m.mesh_facenum[i] > 50000]
            if big:
                self.notes.append(f"{len(big)} drawing{'s' * (len(big) > 1)} with more than 50,000 triangles ({', '.join(harmless(x) for x in big[:3])}): the page gets large and everything takes minutes longer. Export {'them' if len(big) > 1 else 'it'} coarser.")
        mu = [slick[b] for b in {self.model.body(self.model.geom_bodyid[g]).name for _, _, gs in self.feet for g in gs} if b in slick]
        if mu:
            self.doubts.append(f"In the file the feet have {f'a friction of only {min(mu):g}' if min(mu) else 'no friction at all'}, but the floor here gives them {EXAM['friction'][0]} to {EXAM['friction'][1]}. "
                               "Real feet need that grip too: rubber, not bare plastic.")

    def _finish(self, home):
        s = self.spec
        s.option.timestep = .005
        s.option.integrator = mujoco.mjtIntegrator.mjINT_IMPLICITFAST
        s.option.iterations, s.option.ls_iterations = 10, 10
        s.option.cone = mujoco.mjtCone.mjCONE_PYRAMIDAL
        s.visual.global_.offwidth, s.visual.global_.offheight = 1920, 1080
        self.ground = add_terrain(s, self.terrain)
        dress(s)
        probe = s.compile()
        # bit 1: the ground. bit 2: the robot's own parts, except those that overlap as drawn.
        for g in s.geoms:
            if g.name.startswith("ground"):
                g.contype, g.conaffinity, g.friction = 0, 1, [1, .01, .001]
            elif g.contype or g.conaffinity:
                # somebody else's file: which of its parts touch each other stays as its author set it, one bit further up
                g.contype, g.conaffinity = (3, 2) if self.facts is None else (1 | (g.contype & 0x3fffffff) << 1, (g.conaffinity & 0x3fffffff) << 1)
                g.friction, g.condim, g.priority = [1, .01, .001], 3, 0
        for j in s.joints:
            sv = self.servos.get(j.name)
            if not sv:
                continue
            i = probe.joint(j.name).id
            if sv["speed"] is None:            # unknown top speed: 20 rad/s suits direct-drive legs
                sv["speed"] = 20.0
            top = moves(sv)
            arm = max(top * .04 / sv["speed"], probe.dof_armature[probe.jnt_dofadr[i]])
            j.armature, j.frictionloss = arm, 0.02 * top
            j.damping = [top / sv["speed"], 0, 0]   # back-EMF: torque falls to 0 at no-load speed
            if not j.limited == 1 and not probe.jnt_limited[i]:
                j.limited, j.range = 1, np.array([-1.5, 1.5]) * (180 / math.pi if s.compiler.degree else 1)
            kp = top / math.radians(8)                       # full torque at 8 degrees of error
            a = s.add_actuator(name=j.name, target=j.name, trntype=mujoco.mjtTrn.mjTRN_JOINT)
            a.dyntype, a.actdim, a.ctrllimited, a.gear = mujoco.mjtDyn.mjDYN_NONE, 0, 0, [1, 0, 0, 0, 0, 0]       # a file's defaults would leak in
            a.gainprm, a.biasprm = np.zeros(10), np.zeros(10)
            a.gaintype, a.biastype = mujoco.mjtGain.mjGAIN_FIXED, mujoco.mjtBias.mjBIAS_AFFINE
            a.gainprm[0], a.biasprm[1] = kp, -kp
            a.forcelimited, a.forcerange = 1, [-top, top]
        self._exclude_overlaps(s, home)
        m = self.model = s.compile()
        self.nu = m.nu
        if m.nu == 0:
            raise Problem("no driven joints")
        self.joint = m.actuator_trnid[:, 0].copy()
        self.qadr, self.dadr = m.jnt_qposadr[self.joint], m.jnt_dofadr[self.joint]
        self.range = m.jnt_range[self.joint].copy()
        self.names = [m.joint(j).name for j in self.joint]
        self.stall = m.actuator_forcerange[:, 1].copy()            # what the servos can move
        self.full = np.maximum(self.stall, [self.servos[n]["torque"] for n in self.names])       # what their heat and current are counted against
        self.speed = np.array([self.servos[n]["speed"] for n in self.names])
        # holding is not lifting: how many times what it lifts a servo holds in place. 1 unless somebody measured it, and never above its stall torque: there it switches
        # off or burns. Only the tests of standing still use it
        self.firm = np.array([max(1.0, min(self.servos[n].get("holds") or 0, self.servos[n]["torque"]) / moves(self.servos[n])) for n in self.names])
        amps = [stall_amps(self.servos[n])[0] for n in self.names]
        self.amps = None if None in amps else np.array(amps)
        self.idle = None if None in amps else np.array([sum(idle_share(self.servos[n])) / 2 for n in self.names])
        self.tested = next((s["tested"] for s in self.servos.values() if s.get("tested")), "")
        free = [j for j in range(m.njnt) if m.jnt_type[j] == 0][0]
        self.fq, self.fv = m.jnt_qposadr[free], m.jnt_dofadr[free]
        self.root = m.jnt_bodyid[free]
        d = mujoco.MjData(m)
        q = m.qpos0.copy()
        for n, v in home.items():
            q[m.jnt_qposadr[m.joint(n).id]] = v
        linked(m, q)
        self.filed, self.posed = q[self.qadr].copy(), bool(home)       # the joints as somebody drew them, or as the file says that it stands
        q[self.fq:self.fq + 2] = 0
        q[self.fq + 2] = 5
        d.qpos[:] = q
        mujoco.mj_forward(m, d)
        self.solid = [g for g in range(m.ngeom) if m.geom_contype[g] and not m.geom(g).name.startswith("ground")]
        if not self.solid:
            raise Problem("nothing on the robot can touch the floor")
        low = min(lowest(m, d, g) for g in self.solid)
        q[self.fq + 2] = 5 - low + .001
        self.home, self.bent = q, False
        d.qpos[:] = q
        mujoco.mj_forward(m, d)
        # `height` is that of the trunk. Its frame may lie on the floor or above its back: then `lift` is what is missing to the middle of the trunk
        trunk = [g for g in self.solid if m.body_weldid[m.geom_bodyid[g]] == m.body_weldid[self.root]]
        mid = (min(lowest(m, d, g) for g in trunk) + max(2 * d.geom_xpos[g, 2] - lowest(m, d, g) for g in trunk)) / 2 if trunk else d.subtree_com[self.root, 2]
        self.lift = 0.0 if .6 * mid < q[self.fq + 2] < 1.6 * mid else float(mid - q[self.fq + 2])
        self._feet(m, d)
        self.eased = 0.0
        if self.facts is None:
            self._bend(m, d)
            self.drawn = self.home.copy()                  # before the feet are pulled in: that depends on the weight
            self._ease(m, d)
        q = self.home
        d.qpos[:] = q
        mujoco.mj_forward(m, d)
        self.height = float(d.xpos[self.root, 2]) + self.lift
        self.com0 = d.subtree_com[self.root].copy()
        lo = np.min([d.geom_xpos[g] for g in self.solid], 0)
        hi = np.max([d.geom_xpos[g] + m.geom_rbound[g] for g in self.solid], 0)
        self.size = float(max(np.ptp([d.geom_xpos[g][:2] for g in self.solid], 0).max(), hi[2] - lo[2] * 0, .05))
        self.mass = float(m.body_subtreemass[self.root])
        self.R0 = d.xmat[self.root].reshape(3, 3).copy()
        self._feet(m, d)
        self._mirror(m, d)
        self._sense()

    def _exclude_overlaps(self, s, home):
        m = s.compile()
        d = mujoco.MjData(m)
        for n, v in home.items():
            d.qpos[m.jnt_qposadr[m.joint(n).id]] = v
        for j in range(m.njnt):
            if m.jnt_type[j] == 0:
                d.qpos[m.jnt_qposadr[j] + 2] = 50
        mujoco.mj_forward(m, d)
        pairs = {tuple(sorted((int(m.geom_bodyid[a]), int(m.geom_bodyid[b])))) for a, b in d.contact.geom}
        self.overlaps = []
        for a, b in sorted(pairs):
            if a != b and a and b:
                s.add_exclude(bodyname1=m.body(a).name, bodyname2=m.body(b).name)
                self.overlaps.append((m.body(a).name, m.body(b).name))

    def _sense(self):
        """Per foot: position and whether it touches the ground. For the trunk: whether it drags."""
        s = self.spec
        m, d = self.model, mujoco.MjData(self.model)
        d.qpos[:] = self.home
        mujoco.mj_kinematics(m, d)
        for i, (b, p, _) in enumerate(self.feet):
            body = s.body(m.body(b).name)
            body.add_site(name=f"foot{i}", pos=d.xmat[b].reshape(3, 3).T @ (p - d.xpos[b]), size=[.001] * 3, group=4)
            s.add_sensor(name=f"foot{i}_pos", type=mujoco.mjtSensor.mjSENS_FRAMEPOS,
                         objtype=mujoco.mjtObj.mjOBJ_SITE, objname=f"foot{i}")
        for name, b in [(f"foot{i}_on", b) for i, (b, _, _) in enumerate(self.feet)] + [("trunk_on", self.root)]:
            s.add_sensor(name=name, type=mujoco.mjtSensor.mjSENS_CONTACT, objtype=mujoco.mjtObj.mjOBJ_BODY,
                         objname=m.body(b).name, reftype=mujoco.mjtObj.mjOBJ_BODY, refname="world", intprm=[1, 0, 1])
        self.model = s.compile()

    def _bend(self, m, d, depth=.07):
        """A straight leg cannot shorten, so it cannot step. If the legs stand straight, bend them a little:
        feet flat, straight below where they were, `depth` of body height closer."""
        if not self.feet or not all(self._straight(J, Jr) for J, Jr in zip(self.jac, self.jacr)):
            return
        mid = self.range.mean(1)
        best = self.home.copy()
        for (b, p, _), J0 in zip(self.feet, self.jac):
            use = np.abs(J0).max(0) > 1e-6
            q, found = self.home.copy(), None
            for trial in range(12):
                rng = np.random.default_rng(trial)
                q[:] = self.home
                w = self.axis_world @ np.array([0, 1, 0])
                nudge = .25 * np.sign(mid) * (np.abs(w) > .7) if trial == 0 else rng.uniform(-.6, .6, self.nu) * (np.abs(w) > .7)
                q[self.qadr] = np.clip(q[self.qadr] + nudge * use, *self.range.T)
                d.qpos[:] = self.home
                mujoco.mj_forward(m, d)
                R0, local = d.xmat[b].reshape(3, 3).copy(), d.xmat[b].reshape(3, 3).T @ (p - d.xpos[b])
                goal = p + [0, 0, depth * (self.home[self.fq + 2] + self.lift)]
                for _ in range(80):
                    d.qpos[:] = q
                    mujoco.mj_kinematics(m, d)
                    mujoco.mj_comPos(m, d)
                    R = d.xmat[b].reshape(3, 3)
                    at = d.xpos[b] + R @ local
                    Jp, Jr = np.zeros((3, m.nv)), np.zeros((3, m.nv))
                    mujoco.mj_jac(m, d, Jp, Jr, at, b)
                    J = np.vstack([Jp, .1 * Jr])[:, self.dadr] * use
                    E = R0 @ R.T
                    rot = .5 * np.array([E[2, 1] - E[1, 2], E[0, 2] - E[2, 0], E[1, 0] - E[0, 1]])
                    e = np.concatenate([goal - at, .1 * rot])
                    if np.linalg.norm(e) < 1e-4:
                        break
                    q[self.qadr] = np.clip(q[self.qadr] + J.T @ np.linalg.solve(J @ J.T + 1e-5 * np.eye(6), e), *self.range.T)
                err, cost = np.linalg.norm(e), np.abs(q[self.qadr] - self.home[self.qadr]).max()
                # knees may bend either way; prefer the way the joint limits suggest
                cost -= .2 * (np.sign(mid) @ ((q - self.home)[self.qadr] * use) > 0)
                if err < .01 * (self.home[self.fq + 2] + self.lift) and (found is None or cost < found[0]):
                    found = (cost, q[self.qadr].copy())
                    if trial == 0:
                        break
            if found is None:
                return
            best[self.qadr] = np.where(use, found[1], best[self.qadr])
        d.qpos[:] = best
        mujoco.mj_forward(m, d)
        best[self.fq + 2] += .001 - min(lowest(m, d, g) for g in self.solid)
        self.home, self.bent = best, True

    def _ease(self, m, d, above=.28, aim=.25):
        """Standing is a load without a pause. If a servo needs more than `above` of its stall torque just to stand on a floor that does
        not help, pull the feet in towards their hips, trunk as high as before, until the worst one needs `aim`, by at most 40% of the way."""
        d.qpos[:] = self.home
        mujoco.mj_forward(m, d)
        self._feet(m, d)
        n = len(self.feet)
        if n < 4:
            return
        moves = np.array([np.abs(J).max(0) > 1e-6 for J in self.jac])
        own = moves & (moves.sum(0) == 1)                   # a joint in the spine moves several feet: leave it alone
        if not own.any(1).all():
            return
        local = [d.xmat[b].reshape(3, 3).T @ (p - d.xpos[b]) for b, p, _ in self.feet]
        P0 = np.array([p for _, p, _ in self.feet])
        hip = np.array([d.xanchor[self.joint[np.flatnonzero(o)[0]]] for o in own])
        to_hip = (hip - P0) * [1, 1, 0]

        def share():
            """The weight on the feet as evenly as balance allows, straight up, and what that asks of the worst servo."""
            at, J = np.zeros((n, 3)), np.zeros((n, self.nu))
            for i, (b, _, _) in enumerate(self.feet):
                at[i] = d.xpos[b] + d.xmat[b].reshape(3, 3) @ local[i]
                lin = np.zeros((3, m.nv))
                mujoco.mj_jac(m, d, lin, None, at[i], b)
                J[i] = lin[2, self.dadr]
            c = d.subtree_com[self.root]
            up = np.linalg.pinv(np.vstack([np.ones(n), (at - c)[:, :2].T]), rcond=1e-3) @ [m.body_subtreemass[self.root] * 9.81, 0, 0]
            return float((np.abs(up @ J) / self.full).max()), at
        first, _ = share()
        if first <= above:
            return
        q, best = self.home.copy(), (first, self.home, 0.0)
        for k in np.arange(1, 17) * .025:
            goal = P0 + k * to_hip
            for _ in range(40):
                d.qpos[:] = q
                mujoco.mj_kinematics(m, d)
                mujoco.mj_comPos(m, d)
                worst = 0.0
                for i, (b, _, _) in enumerate(self.feet):
                    at, lin = d.xpos[b] + d.xmat[b].reshape(3, 3) @ local[i], np.zeros((3, m.nv))
                    e = goal[i] - at
                    worst = max(worst, np.abs(e).max())
                    mujoco.mj_jac(m, d, lin, None, at, b)
                    J = lin[:, self.dadr] * own[i]
                    q[self.qadr] = q[self.qadr] + J.T @ np.linalg.solve(J @ J.T + 1e-6 * np.eye(3), e)
                q[self.qadr] = np.clip(q[self.qadr], *self.range.T)
                if worst < 1e-4:
                    break
            room = np.minimum(q[self.qadr] - self.range[:, 0], self.range[:, 1] - q[self.qadr])
            if worst > .002 or (room < .15 * np.ptp(self.range, 1))[own.any(0)].any():
                break                                       # out of reach, or no room left to step
            x, _ = share()
            if x < best[0]:
                best = (x, q.copy(), float(k))
            if x <= aim:
                break
        if best[0] > .95 * first:
            return
        self.home, self.eased = best[1].copy(), best[2]
        d.qpos[:] = self.home
        mujoco.mj_forward(m, d)
        self.home[self.fq + 2] += .001 - min(lowest(m, d, g) for g in self.solid)

    def _straight(self, J, Jr):
        """Can this foot be pulled up without swinging it forward or tilting it? If not, the leg is straight."""
        pitch = np.abs(self.axis_world[:, 1]) * (np.abs(J).max(0) > 1e-6) > .7
        hold = [J[0], Jr[1] * (self.home[self.fq + 2] + self.lift)] if pitch.sum() >= 3 else [J[0]]
        A = np.array(hold)[:, pitch]
        if pitch.sum() < 2:
            return False
        up = J[2, pitch]
        up = up - np.linalg.lstsq(A.T, up, rcond=1e-3)[0] @ A
        return np.linalg.norm(up) < .12 * (self.home[self.fq + 2] + self.lift)

    def _feet(self, m, d):
        """A foot is an end of the tree whose lowest point stands on the floor (within 15% of height)."""
        self.feet = []
        for b in range(1, m.nbody):
            if b == self.root or m.body_rootid[b] != m.body_rootid[self.root]:
                continue
            below = [c for c in range(1, m.nbody) if c != b and self._under(m, c, b)]
            gs = [g for g in self.solid if m.geom_bodyid[g] == b or m.geom_bodyid[g] in below]
            if any(m.body_jntnum[c] for c in below) or not gs or not m.body_jntnum[b]:
                continue
            g = min(gs, key=lambda g: lowest(m, d, g))
            z = lowest(m, d, g)
            if z < .15 * (self.home[self.fq + 2] + self.lift) + .004:
                p = d.geom_xpos[g].copy()
                p[2] = z
                self.feet.append((b, p, [x for x in gs]))
        self.jac, self.jacr = [], []
        for b, p, _ in self.feet:
            J = np.zeros((3, m.nv))
            self.axis_world = d.xaxis[self.joint].copy()
            Jr = np.zeros((3, m.nv))
            mujoco.mj_jac(m, d, J, Jr, p, b)
            self.jac.append(chained(m, J, d.qpos)[:, self.dadr])
            self.jacr.append(chained(m, Jr, d.qpos)[:, self.dadr])

    @staticmethod
    def _under(m, c, b):
        while c > 0:
            c = m.body_parentid[c]
            if c == b:
                return True
        return False

    def _mirror(self, m, d):
        """Find each joint's left-right twin about the vertical plane through the travel direction."""
        n = self.nu
        P, A = d.xanchor[self.joint], d.xaxis[self.joint]
        depth = [self._depth(m, m.jnt_bodyid[j]) for j in self.joint]
        # orientation frames can differ, so also compare where the limb goes
        T = np.array([d.subtree_com[m.jnt_bodyid[j]] for j in self.joint])
        c = self.com0[1] * 0 + d.xpos[self.root, 1]
        f = np.array([1, -1, 1.0])
        tol = .03 * self.size + .002
        self.twin, self.twin_sign = np.full(n, -1), np.ones(n)
        for i in range(n):
            pi, ti = (P[i] - [0, c, 0]) * f, (T[i] - [0, c, 0]) * f
            ai = A[i] * [-1, 1, -1]
            best = None
            for k in range(n):
                if depth[k] != depth[i]:
                    continue
                e = np.linalg.norm(P[k] - [0, c, 0] - pi) + np.linalg.norm(T[k] - [0, c, 0] - ti)
                s = A[k] @ ai
                if e < 2 * tol and abs(s) > .95 and (best is None or e < best[0]):
                    best = (e, k, np.sign(s))
            if best:
                self.twin[i], self.twin_sign[i] = best[1], best[2]
        for i in range(n):
            if self.twin[i] >= 0 and self.twin[self.twin[i]] != i:
                self.twin[i] = -1
        legs = np.abs(np.array(self.jac)).max((0, 1)) > 1e-6 if self.jac else np.ones(n, bool)
        # a stray neck or gripper joint may have no twin; a leg joint may not
        self.symmetric = bool(np.all(self.twin[legs] >= 0) and np.mean(self.twin >= 0) >= .75)

    @staticmethod
    def _depth(m, b):
        k = 0
        while b > 0:
            b, k = m.body_parentid[b], k + 1
        return k

    def start_state(self, q=None):
        d = mujoco.MjData(self.model)
        d.qpos[:] = self.home if q is None else q
        out = np.zeros(mujoco.mj_stateSize(self.model, FULL))
        mujoco.mj_getState(self.model, d, out, FULL)
        return out


def lowest(m, d, g):
    """Lowest world z of a geom."""
    R, p, s, t = d.geom_xmat[g].reshape(3, 3), d.geom_xpos[g], m.geom_size[g], m.geom_type[g]
    r = np.abs(R[2])
    if t == G.mjGEOM_SPHERE:
        return p[2] - s[0]
    if t == G.mjGEOM_CAPSULE:
        return p[2] - s[0] - r[2] * s[1]
    if t == G.mjGEOM_CYLINDER:
        return p[2] - r[2] * s[1] - s[0] * math.sqrt(max(0, 1 - r[2] ** 2))
    if t == G.mjGEOM_ELLIPSOID:
        return p[2] - np.linalg.norm(R[2] * s)
    if t == G.mjGEOM_MESH:
        i = m.geom_dataid[g]
        v = m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i] + m.mesh_vertnum[i]]
        return p[2] + (v @ R[2]).min()
    return p[2] - r @ s


# ------------------------------------------------------------------ ground

BEGINS = .35                # m in front of the middle of the robot: there the stairs, the slope or the rough ground begin


def add_terrain(spec, terrain):
    """flat | slope:DEG | stairs:HEIGHT_M | rough:HEIGHT_M. Returns height(x, y)."""
    kind, _, arg = str(terrain).partition(":")
    w = spec.worldbody
    base = [.93, .94, .95, 1]
    try:
        val = float(arg) if arg else None
    except ValueError:
        raise Problem(f"terrain {terrain!r}: {arg!r} is not a number")
    w.add_geom(name="ground", type=G.mjGEOM_PLANE, size=[0, 0, 1], rgba=base)
    if kind == "flat":
        return lambda x, y: np.zeros_like(x)
    if kind == "slope":
        a = math.radians(val or 10)
        if not 0 < a < math.radians(40):
            raise Problem("slope must be between 0 and 40 degrees")
        x0, L = BEGINS, 12.0
        w.add_geom(name="ground_slope", type=G.mjGEOM_BOX, size=[L, 4, .5], rgba=[.80, .84, .88, 1],
                   pos=[x0 + L * math.cos(a) + .5 * math.sin(a), 0, L * math.sin(a) - .5 * math.cos(a)],
                   quat=[math.cos(-a / 2), 0, math.sin(-a / 2), 0])
        return lambda x, y: np.maximum(0, (x - x0) * math.tan(a))
    if kind == "stairs":
        h, run, x0 = val or .02, .25, BEGINS
        for i in range(24):
            w.add_geom(name=f"ground_step{i}", type=G.mjGEOM_BOX, size=[run / 2, 4, (i + 1) * h / 2],
                       pos=[x0 + run * (i + .5), 0, (i + 1) * h / 2],
                       rgba=[.72, .78, .84, 1] if i % 2 else [.82, .86, .90, 1])
        return lambda x, y: np.clip(np.ceil((x - x0) / run), 0, 24) * h
    if kind == "rough":
        h, c, nx, ny, x0 = val or .015, .12, 60, 17, .3
        H = np.random.default_rng(7).uniform(0, h, (nx, ny))
        for i in range(nx):
            for j in range(ny):
                v = H[i, j]
                w.add_geom(name=f"ground_r{i}_{j}", type=G.mjGEOM_BOX, size=[c / 2, c / 2, v / 2 + .01],
                           pos=[x0 + c * (i + .5), c * (j - ny // 2), v / 2 - .01],
                           rgba=[*(np.array([.70, .77, .84]) + .2 * v / h), 1])

        def height(x, y):
            i, j = np.floor((x - x0) / c).astype(int), np.round(y / c).astype(int) + ny // 2
            ok = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
            return np.where(ok, H[np.clip(i, 0, nx - 1), np.clip(j, 0, ny - 1)], 0)
        return height
    if kind in ("bumps", "practice-bumps"):         # cables, door strips, rug edges: one height every 2.5 cm. The exam has a floor of its own
        h, nx, ny = val or .006, 480, 240
        spec.add_hfield(name="ground_bumps", size=[6, 3, h, .05], nrow=ny, ncol=nx, userdata=np.random.default_rng(12 if kind == "bumps" else 11).uniform(0, 1, nx * ny).tolist())
        w.add_geom(name="ground_bumps", type=G.mjGEOM_HFIELD, hfieldname="ground_bumps", rgba=[.80, .84, .88, 1])
        return lambda x, y: np.zeros_like(x)
    raise Problem(f"unknown terrain {terrain!r}: use flat, slope:10, stairs:0.02 or rough:0.015")


# ------------------------------------------------------------------ gait: a sine per joint + posture feedback

class Layout:
    """Maps the few numbers that are searched to every joint's offset, sine, cosine and feedback gains.
    mode 'alternate': the right side does what the left did half a step ago. 'together': both at once.
    'free': no symmetry."""

    def __init__(self, robot, mode, feedback):
        n, self.k = robot.nu, len(SIGNALS)
        self.n, self.mode, self.feedback = n, mode, feedback
        w = 5 + self.k
        rows = []
        amp = np.minimum((robot.range[:, 1] - robot.range[:, 0]) / 2, 1.0)
        off = np.minimum(np.minimum(robot.range[:, 1], 1), np.minimum(-robot.range[:, 0], 1)).clip(.1)
        half = -1 if mode == "alternate" else 1
        done = set()
        for i in range(n):
            if i in done:
                continue
            t, s = robot.twin[i], robot.twin_sign[i]
            tie = mode != "free" and robot.symmetric and t >= 0
            for c in range(w):
                if c >= 5 and not feedback :
                    continue
                v = np.zeros((n, w))
                size = off[i] * .5 if c == 0 else amp[i] * .5 if c < 3 else amp[i] * .3 if c < 5 else .5
                v[i, c] = size
                if tie:
                    f = s if c in (0, 3, 4) else s * half if c < 3 else s * ODD[c - 5]
                    if t == i:
                        if f < 0:
                            continue
                    else:
                        v[t, c] = f * size
                rows.append(v.ravel())
            done.add(i)
            if tie:
                done.add(t)
        self.M = np.array(rows)
        self.dim = len(rows) + 1               # last one is the frequency

    def expand(self, X, f_max):
        X = np.atleast_2d(X)
        W = (X[:, :-1] @ self.M).reshape(len(X), self.n, 5 + self.k)
        f = f_max * (.12 + .88 / (1 + np.exp(-X[:, -1])))
        return dict(off=W[:, :, 0], sin=W[:, :, 1], cos=W[:, :, 2], sin2=W[:, :, 3], cos2=W[:, :, 4], fb=W[:, :, 5:], freq=f)

    def encode(self, off, s, c, s2, c2, fb, freq, f_max):
        w = np.concatenate([np.stack([off, s, c, s2, c2], 1), fb], 1).ravel()
        x = np.linalg.lstsq(self.M.T, w, rcond=None)[0]
        r = np.clip((freq / f_max - .12) / .88, .02, .98)
        return np.append(x, math.log(r / (1 - r)))


class FootLayout:
    """The first, coarse search: a couple of dozen numbers about feet, not joints. How far they step, how high,
    how much the body sways, where they stand, and how they shift when the body tilts. Each leg's Jacobian turns
    a foot motion into joint angles, so any leg works without its own inverse kinematics."""

    def __init__(self, robot, mode, phases, feedback):
        n, self.k = robot.nu, len(SIGNALS)
        self.n, self.mode, self.feedback = n, mode, feedback
        w = 5 + self.k
        h = robot.height
        J = np.array(robot.jac)                             # feet x 3 x joints
        own = (np.abs(J).max(1) > 1e-6).sum(0) == 1         # joints that move exactly one foot
        P = np.array([p for _, p, _ in robot.feet]) - robot.home[robot.fq:robot.fq + 3]
        side = np.where(np.abs(P[:, 1]) < .02 * robot.size, 0, np.sign(P[:, 1]))
        front = P[:, 0] / max(np.abs(P[:, 0]).max(), 1e-6) if np.ptp(P[:, 0]) > .1 * h else np.zeros(len(P))
        inv = []
        for i in range(len(P)):
            Jr = J[i] * own
            lam = (.12 * max(np.linalg.norm(Jr, axis=0).max(), 1e-6)) ** 2
            inv.append(Jr.T @ np.linalg.inv(Jr @ Jr.T + lam * np.eye(3)))
        X, Y, Z = np.eye(3)
        one, rows, x0, self.names = np.ones(len(P)), [], [], []

        def add(start, size, parts, name=""):
            """parts: (column, axis, weight per foot)"""
            v = np.zeros((n, w))
            for col, ax, wt in parts:
                for i in range(len(P)):
                    v[:, col] += inv[i] @ ax * wt[i] * size
            if np.abs(v).max() > 1e-9:
                rows.append(v.ravel())
                x0.append(start)
                self.names.append(name)

        c, s = np.cos(phases), np.sin(phases)
        # with a = wt + phase: x = -stride cos a, z = lift sin a, so the foot is up while it swings forward
        add(1.0, .24 * h, [(2, X, -c), (1, X, s)], "stride")
        add(1.0, .12 * h, [(1, Z, c), (2, Z, s)], "lift")
        add(0, .06 * h, [(2, Z, c), (1, Z, -s)])
        c2, s2 = np.cos(2 * phases), np.sin(2 * phases)
        add(0, .05 * h, [(3, Z, c2), (4, Z, s2)])
        add(0, .05 * h, [(4, Z, c2), (3, Z, -s2)])
        add(0, .06 * h, [(3, X, c2), (4, X, s2)])
        if mode == "alternate" and len(P) < 4:
            add(0, .12 * h, [(1, Y, one * np.sign(c @ side))], "sway")                  # sway: all feet left, then right, once per step cycle
            add(0, .12 * h, [(2, Y, one)])
        add(0, .10 * h, [(0, X, one)])
        add(0, .10 * h, [(0, Y, side)])
        add(0, .10 * h, [(0, Z, one)], "crouch")
        if np.any(front):
            add(0, .08 * h, [(0, Z, front)])
            add(0, .12 * h, [(1, X, s * front), (2, X, -c * front)])
        if feedback:
            for r in (0, 3):                                # angle, then its rate
                add(0, .5 * h, [(5 + r, Y, one)])           # tipping sideways: put the feet there
                add(0, .5 * h, [(5 + r, Z, side)])
                add(0, .5 * h, [(6 + r, X, one)])
                if np.any(front):
                    add(0, .5 * h, [(6 + r, Z, front)])
                add(0, .3 * h, [(7 + r, X, side)])          # turning: longer push on one side
            for col, ax in ((5, X), (6, Y)):                # flat feet: ankles answer body tilt directly
                v = np.zeros((n, w))
                for i, (b, _, _) in enumerate(robot.feet):
                    m = robot.model
                    for j in range(n):
                        if own[j] and m.jnt_bodyid[robot.joint[j]] == b or own[j] and self._ankle(m, robot, j, b):
                            v[j, col] = .5 * robot.axis_world[j] @ ax
                if np.abs(v).max() > 1e-6 and len(P) < 4:
                    rows.append(v.ravel())
                    x0.append(0)
        spare = [j for j in range(n) if not own[j]]
        if spare:                                           # spine, neck, tail: their own sines
            full = Layout(robot, mode if robot.symmetric else "free", False)
            for v in full.M:
                hit = np.unravel_index(np.flatnonzero(v), (n, w))
                if set(hit[0]) <= set(spare) and set(hit[1]) <= {1, 2}:
                    rows.append(v)
                    x0.append(0)
        self.M, self.dim = np.array(rows), len(rows) + 1
        self.x0 = np.array(x0, float)

    @staticmethod
    def _ankle(m, robot, j, b):
        """A joint within 15% of body height of the foot's own joint: a two-axis ankle."""
        k = m.body_parentid[b]
        return m.jnt_bodyid[robot.joint[j]] == k and np.linalg.norm(m.body_pos[b]) < .15 * robot.height

    expand = Layout.expand


def lanes(v, tol):
    """Group positions that are closer than tol; returns the group number of each, in order."""
    o, g, k = np.argsort(v, kind="stable"), np.zeros(len(v), int), 0
    for a, b in zip(o[:-1], o[1:]):
        k += v[b] - v[a] > tol
        g[b] = k
    return g


def foot_mode(robot, P, ph):
    """Which left-right symmetry a phase pattern has."""
    if not robot.symmetric:
        return "free"
    d = []
    for i, p in enumerate(P):
        j = int(np.argmin(np.linalg.norm(P[:, :2] - p[:2] * [1, -1], axis=1)))
        d.append(np.cos(ph[i] - ph[j]))
    return "together" if min(d) > .99 else "alternate" if max(d) < -.99 else "free"


def seeds(robot, feedback, f_max):
    """Starting ideas, one island each: (label, layout, first guess)."""
    F, out = robot.feet, []
    lf = lambda f: math.log(np.clip((f / f_max - .12) / .88, .02, .98) / (1 - np.clip((f / f_max - .12) / .88, .02, .98)))
    if len(F) >= 2:
        P = np.array([p for _, p, _ in F]) - robot.home[robot.fq:robot.fq + 3]
        row, col = lanes(-P[:, 0], .08 * robot.size), lanes(-P[:, 1], .08 * robot.size)
        for c in set(col):                                  # row: how manieth in its own column, front first
            i = np.where(col == c)[0]
            row[i[np.argsort(-P[i, 0], kind="stable")]] = np.arange(len(i))
        nr = row.max() + 1
        pats = {"alternate": math.pi * ((row + col) % 2)}    # chessboard: trot, tripod, or left-right-left
        if nr > 1:
            pats["wave"] = math.pi * col - 2 * math.pi * row / nr * (.5 if nr == 2 else 1)
            pats["bound"] = math.pi * (row % 2)
        else:
            pats["hop"] = np.zeros(len(F))
        pats = {k: (foot_mode(robot, P, ph), ph) for k, ph in pats.items()}
        # slower patterns for small tall robots, faster for low ones: a leg swings like a pendulum
        f0 = np.clip(.5 / math.sqrt(robot.height), .7, .75 * f_max)
        for k, (mode, ph) in pats.items():
            for q in (.8, 1.4) if k == "alternate" else (1.0,):
                lay = FootLayout(robot, mode, ph, feedback)
                if len(lay.M):
                    out.append((f"{k} {q * f0:.1f} Hz", lay, np.append(lay.x0, lf(q * f0))))
        lay = FootLayout(robot, *pats["alternate"], feedback)
        if len(lay.M):
            x = lay.x0.copy()
            x[:1] *= .4
            out.append(("small steps", lay, np.append(x, lf(1.4 * f0))))
        if len(F) < 4 and pats["alternate"][0] == "alternate" and len(lay.M):
            # what people write by hand for two legs: knees bent, the body over one foot, the other one up and a short step ahead
            for q in (.8, 1.1):
                x = lay.x0.copy()
                for name, v in MARCH.items():
                    if name in lay.names:
                        x[lay.names.index(name)] = v
                out.append((f"march {q * f0:.1f} Hz", lay, np.append(x, lf(q * f0))))
    if len(F) < 2:
        d = mujoco.MjData(robot.model)
        d.qpos[:] = robot.home
        mujoco.mj_forward(robot.model, d)
        x = d.xanchor[robot.joint][:, 0]
        x = x - x.min()
        L = max(np.ptp(x), .05)
        z = np.zeros(robot.nu)
        for k in (1.0, 1.6):
            a = 2 * math.pi * k * x / L
            for mode in ("together", "alternate"):
                lay = Layout(robot, mode if robot.symmetric else "free", feedback)
                if lay.dim > 1:
                    out.append((f"ripple x{k:g} {mode}", lay, lay.encode(z, .35 * np.cos(a), .35 * np.sin(a), z, z,
                                                                        np.zeros((robot.nu, len(SIGNALS))), 1.2, f_max)))
    return out


# ------------------------------------------------------------------ simulation, many robots at once

def quat_rpy(q, yaw0):
    w, x, y, z = q.T
    roll = np.arctan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y))
    pitch = np.arcsin(np.clip(2 * (w * y - z * x), -1, 1))
    yaw = np.arctan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
    return roll, pitch, (yaw - yaw0 + np.pi) % (2 * np.pi) - np.pi


class Sim:
    """Runs gaits x worlds in parallel on the CPU."""

    def __init__(self, robot, threads=None):
        self.r = robot
        asked = os.environ.get("OMP_NUM_THREADS", "")                 # who has set this for the whole machine means us too
        self.threads = threads or (int(asked) if asked.isdigit() else 0) or max(1, (os.cpu_count() or 4) - 1)
        self.pool = mjrollout.Rollout(nthread=self.threads)
        self.datas = [mujoco.MjData(robot.model) for _ in range(self.threads)]
        yaw = math.atan2(robot.R0[1, 0], robot.R0[0, 0])
        self.yaw0 = yaw
        # posture is measured in the travel frame: x is the way it goes, whatever the body faces
        self.c, self.s = math.cos(yaw), math.sin(yaw)

    def close(self):
        self.pool.close()

    def signals(self, qpos, qvel):
        r = self.r
        q = qpos[:, r.fq + 3:r.fq + 7]
        # express body orientation relative to its start heading, on the travel axes
        h = -self.yaw0 / 2
        zq = np.array([math.cos(h), 0, 0, math.sin(h)])
        w0, z0 = zq[0], zq[3]
        w, x, y, z = q.T
        qt = np.stack([w * w0 - z * z0, x * w0 + y * z0, y * w0 - x * z0, w * z0 + z * w0], 1)   # q * zq
        roll, pitch, yaw = quat_rpy(qt, 0.0)
        g = qvel[:, r.fv + 3:r.fv + 6]
        gx, gy = self.c * g[:, 0] - self.s * g[:, 1], self.s * g[:, 0] + self.c * g[:, 1]
        return np.stack([roll, pitch, yaw, gx, gy, g[:, 2]], 1)

    def run(self, G_, seconds, models=None, starts=None, latency=None, noise=0., push=None, rng=None, record=False, drive=None, since=None,
            policy=None, path=False, low=.45, stiff=None, lead=0):
        """G_: gaits (dict of arrays, length P). models: length P list or None. Returns metrics (and states).
        drive: steps x P x 4 commands, as `commands` makes them; G_["D"] then says what each one does to the gait.
        since: per run, the step from which dx, dy and yaw are counted.
        policy: instead of G_, a function (step, qpos, qvel, alive) -> joint targets of all P runs, with P in policy.n.
        stiff: per run, how much stiffer than drawn its servos are (its model must say the same).
        path: also return x, y, height, heading and uprightness after every step. low: a trunk below this share of its height has fallen.
        record: True, or the runs whose states are wanted.
        lead: so many steps run before anything counts, in addition to `seconds`: a controller with its own clock stands first. `push` is counted from there;
        states and commands hold these steps too."""
        r, m = self.r, self.r.model
        P = policy.n if policy else len(G_["freq"])
        nsub = max(1, int(round(CTRL_DT / (models[0] if models else m).opt.timestep)))
        cur = np.tile(r.start_state(), (P, 1)) if starts is None else starts.copy()
        steps = int(round(seconds / CTRL_DT)) + lead
        kept = slice(None) if record is True or not record else record
        nq, nv = m.nq, m.nv
        home, height = r.home[r.qadr], r.height
        lo, hi = r.range.T
        alive, t_alive = np.ones(P, bool), np.zeros(P)
        dist, side, turn = np.zeros(P), np.zeros(P), np.zeros(P)
        power, slip, drag = np.zeros(P), np.zeros(P), np.zeros(P)
        nf = len(r.feet)
        down = np.zeros((P, nf))
        tilt = np.zeros(P)
        kp = m.actuator_gainprm[:, 0] * (1 if stiff is None else stiff[:, None, None])
        x0 = cur[:, 1 + r.fq].copy()
        y0 = cur[:, 1 + r.fq + 1].copy()
        hist, traj, tq_max, tq_sq = [], [], np.zeros((P, r.nu)), np.zeros((P, r.nu))
        lat = np.zeros(P, int) if latency is None else latency
        ctrl_log = []
        yaw, last, ref = np.zeros(P), np.zeros(P), np.zeros(P)
        amps_sum, amps_max = np.zeros(P), np.zeros(P)
        way = np.zeros((P, steps - lead, 5))

        def law(k, qpos, qvel):
            nonlocal ref
            t = k * CTRL_DT
            sg = self.signals(qpos, qvel)
            if noise:
                sg = sg + rng.normal(0, noise, sg.shape) * [1, 1, 1, 5, 5, 5]
            a = 2 * np.pi * G_["freq"] * t
            ramp = min(1, t / .4)
            waves = [G_[h] for h in WAVES]
            if drive is not None:
                e = drive[k]
                waves = [b + np.einsum("pc,pcj->pj", e[:, :3], G_["D"][:, :, i]) for i, b in enumerate(waves)]
                ramp = ramp * e[:, 3:]
                ref = np.where(np.abs(e[:, 2]) > .02, sg[:, 2], ref)           # while it turns, any heading is the right one
                sg = sg.copy()
                sg[:, 2] = (sg[:, 2] - ref + np.pi) % (2 * np.pi) - np.pi
            off, s1, c1, s2, c2 = waves
            u = home + ramp * (off + s1 * np.sin(a)[:, None] + c1 * np.cos(a)[:, None]
                               + s2 * np.sin(2 * a)[:, None] + c2 * np.cos(2 * a)[:, None])
            return u + np.einsum("pjs,ps->pj", G_["fb"], np.clip(sg * SIG_SCALE, -1, 1))

        for k in range(steps):
            qpos, qvel = cur[:, 1:1 + nq], cur[:, 1 + nq:1 + nq + nv]
            if lead and k == lead:
                x0, y0 = cur[:, 1 + r.fq].copy(), cur[:, 2 + r.fq].copy()
                for a in (yaw, t_alive, side, turn, tilt, power, slip, drag, down, tq_max, tq_sq, amps_sum, amps_max):
                    a[:] = 0
            u = np.clip(policy(k, qpos, qvel, alive) if policy else law(k, qpos, qvel), lo, hi)
            hist.append(u)
            if lat.any():
                u = np.stack([hist[max(0, k - lat[p])][p] for p in range(P)])
            if push is not None and k - lead in push:
                cur[:, 1 + nq + r.fv:1 + nq + r.fv + 2] += push[k - lead]
            if since is not None:
                new = since == k
                x0, y0, yaw = np.where(new, cur[:, 1 + r.fq], x0), np.where(new, cur[:, 2 + r.fq], y0), np.where(new, 0, yaw)
            st, sen = self.pool.rollout(models if models else m, self.datas, cur, np.repeat(u[:, None], nsub, 1))
            prev, cur = cur, st[:, -1].copy()
            bad = ~np.isfinite(cur).all(1)
            if bad.any():
                cur[bad] = prev[bad]
            q, v = st[:, :, 1:1 + nq], st[:, :, 1 + nq:1 + nq + nv]
            qj, vj = q[:, :, r.qadr], v[:, :, r.dadr]
            # what the shaft delivers (and what heats the motor): drive minus back-EMF
            tq = np.clip(np.clip(kp * (u[:, None] - qj), -r.stall, r.stall) - r.stall / r.speed * vj, -r.stall, r.stall)
            tq_max = np.where(alive[:, None], np.maximum(tq_max, np.abs(tq).max(1)), tq_max)
            tq_sq += (tq ** 2).mean(1) * alive[:, None]
            if r.amps is not None:          # a DC motor's current follows its torque
                amp = ((r.idle + (1 - r.idle) * np.abs(tq) / r.full) * r.amps).sum(2).mean(1) * alive
                amps_sum += amp
                amps_max = np.maximum(amps_max, amp)
            on = sen[:, :, 3 * nf:4 * nf] > 0
            fxy = sen[:, :, :3 * nf].reshape(P, nsub, nf, 3)[..., :2]
            if nsub > 1 and nf:
                vf = np.linalg.norm(np.diff(fxy, axis=1), axis=3).sum(1) / (CTRL_DT * (nsub - 1) / nsub)
                slip += (vf * on[:, 1:].mean(1)).mean(1) * alive
            down += on.mean(1) * alive[:, None]
            drag += (sen[:, :, 4 * nf] > 0).mean(1) * alive
            power += np.abs(tq * vj).sum(2).mean(1) * alive
            x, y, z = cur[:, 1 + r.fq], cur[:, 2 + r.fq], cur[:, 3 + r.fq]
            sg = self.signals(cur[:, 1:1 + nq], cur[:, 1 + nq:1 + nq + nv])
            up = np.cos(sg[:, 0]) * np.cos(sg[:, 1])
            hgt = z + r.lift * up - r.ground(x, y)
            ok = alive & ~bad & (up > .5) & (hgt > low * height) & (hgt < 2.2 * height + .05)
            t_alive += ok * CTRL_DT
            dist = np.where(ok, x - x0, dist)
            side = np.where(ok, np.abs(y - y0), side)
            turn += np.abs(sg[:, 2]) * ok
            yaw += ((sg[:, 2] - last + np.pi) % (2 * np.pi) - np.pi) * ok
            last = sg[:, 2]
            way[:, max(0, k - lead)] = np.stack([x, y, hgt, yaw, up], 1)
            tilt += (1 - up) * ok
            alive = ok
            if record:
                traj.append(st[kept].copy())
                ctrl_log.append(u[kept].copy())
            elif not alive.any():
                break
        n = np.maximum(1, t_alive / CTRL_DT)
        out = dict(distance=dist, side=side, seconds=t_alive, fell=~alive, turn=turn / n, tilt=tilt / n,
                   power=power / n, slip=slip / n, drag=drag / n, down=down / n[:, None], torque_max=tq_max, torque_rms=np.sqrt(tq_sq / n[:, None]),
                   yaw=yaw, dx=x - x0, dy=y - y0, amps=amps_sum / n, amps_max=amps_max)
        if path:
            out["path"] = way
        if record:
            out["states"], out["ctrl"] = np.concatenate(traj, 1), np.stack(ctrl_log, 1)
        return out


def score(r, M, seconds, heat=1.0):
    """Meters per second in body lengths, minus falling, drifting, wobbling and waste."""
    L = max(r.height, .05)
    v = M["distance"] / seconds / L
    pace = PACE * M["distance"] / seconds / math.sqrt(9.81 * L)     # Froude: comparable for any size
    live = M["seconds"] / seconds
    going = np.clip(v / .5, 0, 1)           # staying up only counts on the way somewhere
    lazy = np.maximum(0, .2 - M["down"]).mean(1) + np.maximum(0, M["down"] - .9).mean(1) if M["down"].size else 0
    cot = M["power"] / (r.mass * 9.81 * np.maximum(M["distance"] / np.maximum(M["seconds"], .1), .05))
    return (pace * np.where(v > 0, live, 1) + live * (.2 + going) - .5 * M["side"] / seconds / L - .4 * M["turn"]
            - 1.0 * M["tilt"] - .5 * M["slip"] / L - 1.0 * M["drag"] - 3 * lazy - .02 * np.minimum(cot, 20)
            - heat * HEAT * np.maximum(0, M["torque_rms"] / r.full - r.max_load).max(1)
            - heat * HEAT / 2 * np.maximum(0, M["torque_rms"] / r.full - r.max_load).mean(1))


def flat_score(robot, M, *how):
    P, n = M["distance"].shape
    return score(robot, {k: v.reshape(P * n, *v.shape[2:]) for k, v in M.items()}, *how).reshape(P, n)


def worlds(robot, n, rng, hard=1.0, strength=None, fed=True):
    """Copies of the robot with different friction, mass, and motor strength. strength: (from, to) instead of 0.7 to 1.
    If the robot has a supply (`robot.fed`), every world gets another copy of it, and all servos of a world hang on the same one. Then 0.77 is the weakest instead of 0.7: the 10% of
    a sagging battery are in the supply already. A supply that leaves less than half of the strength leaves nothing: the servos switch off, as in `limits`. fed=False: as if the volts did not fall."""
    out, fed = [], robot.fed if fed else None
    for i in range(n):
        m = robot.model.__copy__()
        m.geom_friction[:, 0] = rng.uniform(1 - .5 * hard, 1 + .2 * hard)
        k = rng.uniform(1 - .2 * hard, 1 + .2 * hard, m.nbody)
        m.body_mass[:] *= k
        m.body_inertia[:] *= k[:, None]
        s = rng.uniform(*(strength or (1 - (.3 if fed is None else .23) * hard, 1.0)), m.nu)
        if fed is not None:
            left = fed[0] + rng.random() * (fed[1] - fed[0])
            s = s * np.where(left < OFF, 0, left)
        m.actuator_forcerange[:] *= s[:, None]
        m.actuator_gainprm[:, 0] *= s
        m.actuator_biasprm[:, 1] *= s
        out.append(m)
    return out


class Trial:
    """Tries gaits in several worlds at once: some with tight gears, some with loose ones."""

    def __init__(self, robot, threads):
        self.robot, self.loose, self.threads = robot, with_play(robot, robot.play, fine=False) if robot.play else None, threads
        self.sims = [Sim(robot, threads)] + ([Sim(self.loose, threads)] if self.loose else [])
        self.floor = None

    def close(self):
        for s in self.sims + ([self.floor] if self.floor else []):
            s.close()

    def rough(self, G_, seconds, flat, bumpy, rng, much=1.0, tight=0, stops=True, sticks=None, since=None):
        """Every gait in the same few worlds with everything wrong at once, like the exam's but drawn anew: loose gears, a round and stiff floor,
        soft or stiff servos, a crooked start, noise, delay, a nudge from any side at any moment, and in every other world a stop in between.
        `tight` worlds as drawn come first, then `flat` ones, then `bumpy` ones. much: 1 = as bad as the exam. Metrics as from `run`, with
        `distance` per second of walking x seconds. sticks: steps x gaits x worlds x 4 instead of walking and stopping; since: as in `run`."""
        P, steps, parts = len(G_["freq"]), int(round(seconds / CTRL_DT)), []
        if self.robot.terrain != "flat":                    # its own ground is what it has to master
            flat, bumpy = flat + bumpy, 0
        if bumpy and not self.floor:
            b = Robot(self.robot.source, f"practice-bumps:{EXAM['bump']}", self.robot.servo_name, self.robot.facts is not None)
            b.fed = self.robot.fed
            self.floor = Sim(with_play(b, b.play, fine=False) if b.play else b, self.threads)
        if "D" not in G_:
            G_ = dict(G_, D=np.zeros((P, 3, 5, self.robot.nu)))
        for sim, m, easy in ((self.sims[0], tight, True), (self.sims[-1], flat, False), (self.floor, bumpy, False)):
            if not m:
                continue
            r, k = sim.r, 0 if easy else much
            W, stiff = worlds(r, m, rng, k), np.ones(m) if easy else 8 / rng.uniform(8 - 3 * much, 8 + 2 * much, m)
            st = np.tile(r.start_state(), (m, 1))
            st[:, 1 + r.qadr] += rng.normal(0, EXAM["tilt"], (m, r.nu)) * k
            linked(r.model, st[:, 1:1 + r.model.nq])
            if sim is self.floor:
                st[:, 1 + r.fq] += rng.uniform(-4, -1, m)
                st[:, 2 + r.fq] += rng.uniform(-1.5, 1.5, m)
                st[:, 3 + r.fq] += EXAM["bump"]
            for w_, x in zip(W, stiff):
                w_.actuator_gainprm[:, 0] *= x
                w_.actuator_biasprm[:, 1] *= x
                hard_floor(w_)
            begin, side = rng.uniform(.3, .75, m) * steps, rng.uniform(0, 2 * np.pi, m)
            hit = np.stack([np.cos(side), np.sin(side)], 1) * EXAM["nudge"] * k / 5
            push = {} if easy else {j: np.tile(np.where(((j >= begin) & (j < begin + 5))[:, None], hit, 0), (P, 1)) for j in range(int(begin.min()), int(begin.max()) + 6)}
            stick, rest = np.ones((steps, m, 4)) * [1, 0, 0, 1], np.zeros(m)
            if stops and not easy:                          # stand for 0.8 to 1.6 s, from a random moment of the step
                stop, rest = rng.uniform(.25, .55, m) * steps, rng.uniform(40, 80, m) * (np.arange(m) % 2 == 0)
                at = np.arange(steps)[:, None]
                stick[(at >= stop) & (at < stop + rest)] = 0
            stick, mine = np.tile(stick, (1, P, 1)), slice(done := sum(p["fell"].shape[1] for p in parts), done + m)
            if sticks is not None:
                stick, rest = sticks[:, :, mine].reshape(steps, P * m, 4), rest * 0
            M = sim.run({a: np.repeat(b, m, 0) for a, b in G_.items()}, seconds, W * P, starts=np.tile(st, (P, 1)), latency=np.tile(rng.permutation(m) % EXAM["delay"], P),
                        noise=EXAM["noise"] * k, push=push, rng=rng, drive=commands(stick, steps),
                        stiff=np.tile(stiff, P), since=None if since is None else np.tile(since[mine], P))
            M["distance"] = M["distance"] * np.tile(steps / (steps - rest), P)
            M["strength"] = np.tile(np.array([w_.actuator_forcerange[:, 1] for w_ in W]) / r.stall, (P, 1))
            parts.append({a: b.reshape(P, m, *b.shape[1:]) for a, b in M.items() if isinstance(b, np.ndarray)})
        return {a: np.concatenate([p[a] for p in parts], 1) for a in parts[0]}

    def run(self, G_, seconds, n, rng, hard, as_drawn=True, tilt=0., drive=None, since=None, **kw):
        """Every gait in `n` worlds. Metrics have shape (gaits, worlds, ...). drive: steps x gaits x 4, or x gaits x worlds x 4; since: per world."""
        P, k = len(G_["freq"]), n // 2 if self.loose else 0       # the last k worlds have loose gears
        parts, first = [], 0
        if drive is not None and drive.ndim == 3:
            drive = np.repeat(drive[:, :, None], n, 2)
        for sim, m in zip(self.sims, (n - k, k)):
            if not m:
                continue
            mine = slice(first, first + m)
            first += m
            r = sim.r
            W = [r.model] + worlds(r, m - 1, rng, hard) if as_drawn and sim is self.sims[0] else worlds(r, m, rng, hard)
            st = np.tile(r.start_state(), (P * m, 1))
            if tilt:
                st[:, 1 + r.qadr] += rng.normal(0, tilt, (P * m, r.nu))
                linked(r.model, st[:, 1:1 + r.model.nq])
            M = sim.run({a: np.repeat(b, m, 0) for a, b in G_.items()}, seconds, W * P, starts=st,
                        latency=np.tile(np.arange(m) % 3, P), rng=rng,
                        drive=None if drive is None else drive[:, :, mine].reshape(len(drive), P * m, 4),
                        since=None if since is None else np.tile(since[mine], P), **kw)
            parts.append({a: b.reshape(P, m, *b.shape[1:]) for a, b in M.items() if isinstance(b, np.ndarray)})
        return {a: np.concatenate([p[a] for p in parts], 1) for a in parts[0]}


class CMA:
    """Covariance matrix adaptation evolution strategy (Hansen's tutorial, active-free version)."""

    def __init__(self, x, sigma, pop, rng):
        n = len(x)
        self.x, self.sigma, self.n, self.pop, self.rng = x.copy(), sigma, n, pop, rng
        mu = pop // 2
        w = math.log(mu + .5) - np.log(np.arange(1, mu + 1))
        self.w, self.mu = w / w.sum(), mu
        me = self.me = 1 / (self.w ** 2).sum()
        self.cs, self.cc = (me + 2) / (n + me + 5), (4 + me / n) / (n + 4 + 2 * me / n)
        self.c1 = 2 / ((n + 1.3) ** 2 + me)
        self.cmu = min(1 - self.c1, 2 * (me - 2 + 1 / me) / ((n + 2) ** 2 + me))
        self.d = 1 + 2 * max(0, math.sqrt((me - 1) / (n + 1)) - 1) + self.cs
        self.C, self.ps, self.pc = np.eye(n), np.zeros(n), np.zeros(n)
        self.B, self.D, self.g = np.eye(n), np.ones(n), 0
        self.chi = math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n))
        self.best = (-np.inf, x.copy())

    def ask(self):
        z = self.rng.normal(size=(self.pop, self.n))
        self.Y = z * self.D @ self.B.T
        X = self.x + self.sigma * self.Y
        return X

    def tell(self, X, f):
        o = np.argsort(-f)
        if f[o[0]] > self.best[0]:
            self.best = (float(f[o[0]]), X[o[0]].copy())
        y = self.Y[o[:self.mu]]
        yw = self.w @ y
        self.x = self.x + self.sigma * yw
        self.g += 1
        Ci = self.B @ (yw @ self.B / self.D)
        self.ps = (1 - self.cs) * self.ps + math.sqrt(self.cs * (2 - self.cs) * self.me) * Ci
        h = np.linalg.norm(self.ps) / math.sqrt(1 - (1 - self.cs) ** (2 * self.g)) < (1.4 + 2 / (self.n + 1)) * self.chi
        self.pc = (1 - self.cc) * self.pc + h * math.sqrt(self.cc * (2 - self.cc) * self.me) * yw
        self.C = ((1 - self.c1 - self.cmu) * self.C + self.c1 * np.outer(self.pc, self.pc)
                  + self.cmu * (y.T * self.w) @ y)
        self.sigma *= math.exp(min(.6, self.cs / self.d * (np.linalg.norm(self.ps) / self.chi - 1)))
        if self.g % max(1, int(1 / (10 * self.n * (self.c1 + self.cmu)))) == 0:
            self.C = (self.C + self.C.T) / 2
            w, self.B = np.linalg.eigh(self.C)
            self.D = np.sqrt(np.clip(w, 1e-12, None))


def pick(gaits, i):
    return {k: v[i:i + 1] for k, v in gaits.items()}


def effort(robot):
    """How many walks to try. Two legs are harder than four."""
    return 24000 if len(robot.feet) < 4 else 10000


MARCH = dict(stride=.3, lift=.4, sway=1.2, crouch=1.0)      # the marching idea for two legs, in the units of FootLayout
WARM = 60.0                 # what a servo costs whose average load is above max_load, per unit of stall torque
FALL = 3.0                  # what a fall costs once the faults come in, on top of the way it did not go
# The rounds after the first: up to which share of the budget, how many ideas are still in, how bad the faults are (1 = the exam),
# seconds, and how many worlds as drawn, flat with all faults, and with bumps.
ROUNDS = dict(two=((.45, 3, .7, 5.0, 0, 2, 2), (1.0, 2, 1.25, 5.0, 1, 3, 3)),
              more=((.5, 3, .7, 4.0, 1, 2, 0), (1.0, 2, 1.25, 5.0, 1, 3, 1)))


def train(robot, budget=None, feedback=True, seed=0, threads=None, start=None, log=print, f_max=3.0, pool=None):
    """Search in three rounds: many ideas briefly in the ideal world, the best three longer with faults, then the last two with every fault
    of the exam, somewhat worse than there. Which of them wins is settled in worlds that none of them has seen.
    pool: a list that gets the gaits worth a second look: the one it began with, the best before the last round, and the winner. See `keep_best`."""
    budget = budget or effort(robot)
    rng = np.random.default_rng(seed)
    trial = Trial(robot, threads)
    t0 = time.time()
    isl = [dict(label=l, lay=lay, es=CMA(x, .35 if isinstance(lay, FootLayout) else .25, 16, rng))
           for l, lay, x in seeds(robot, feedback, f_max)]
    if not isl:
        raise Problem("no feet on the floor and no spine to ripple: nothing to walk with")
    if start is not None:
        lay = Layout(robot, start["mode"], feedback)
        x = lay.encode(*(np.array(start[k]) for k in ("off", "sin", "cos", "sin2", "cos2", "fb")), start["freq"], f_max)
        isl = [dict(label="previous gait", lay=lay, es=CMA(x, .12, 24, rng))] + isl[:4]
    hist, evals = [], 0

    def step(group, seconds, much, tight, flat, bumpy, heat):
        nonlocal evals
        Xs = [g["es"].ask() for g in group]
        ex = [g["lay"].expand(X, f_max) for g, X in zip(group, Xs)]
        pack = {k: np.concatenate([e[k] for e in ex]) for k in ex[0]}
        P, nw = len(pack["freq"]), tight + flat + bumpy
        if not much:
            f = score(robot, trial.sims[0].run(pack, seconds), seconds, heat)[:, None]
        else:
            M = trial.rough(pack, seconds, flat, bumpy, rng, much, tight)
            f = flat_score(robot, M, seconds, heat) - FALL * M["fell"]
        f = .6 * f.mean(1) + .4 * f.min(1)
        if much:                                    # heat once more as the exam counts it, over all worlds: only a gait that is too hot pays
            f = f - WARM * np.maximum(0, (M["torque_rms"] * M["strength"]).mean(1) / robot.full - robot.max_load).max(1)
        reg = .002 * np.concatenate([(X[:, :-1] ** 2).sum(1) for X in Xs])
        f = f - reg
        evals += P * nw
        i = 0
        for g, X in zip(group, Xs):
            g["es"].tell(X, f[i:i + len(X)])
            g["f"] = .7 * g.get("f", f[i:i + len(X)].max()) + .3 * f[i:i + len(X)].max()
            i += len(X)
        hist.append((round(time.time() - t0, 2), float(max(g["f"] for g in group))))

    def until(share, *how):
        """Counted in walks, not seconds, so a slow computer takes longer but finds the same gait."""
        step(*how)
        while evals < share * budget:
            step(*how)

    legs2 = len(robot.feet) < 4                     # two legs often fall late: watch them for longer
    until(.2 if legs2 else .25, isl, 6.0 if legs2 else 3.0, 0, 1, 0, 0, .3)
    for last, (share, keep, much, seconds, *n) in enumerate(ROUNDS["two" if legs2 else "more"]):
        isl.sort(key=lambda g: -g["f"])
        log(f"  {time.time() - t0:4.0f}s  tried {evals} walks; best ideas: " + ", ".join(f"{g['label']} ({g['f']:.2f})" for g in isl[:3]))
        isl = isl[:keep]
        for i, g in enumerate(isl):
            g.pop("f")
            g["es"].sigma = max(g["es"].sigma, .12)
            if last and pool is not None:
                pool.append(dict({k: v[0].tolist() for k, v in g["lay"].expand(g["es"].x, f_max).items()}, mode=g["lay"].mode, idea=g["label"]))
            if start is not None:                               # a score from an easier round would stay the best one for ever
                g["es"].best = (-np.inf, g["es"].x.copy())
            if last and isinstance(g["lay"], FootLayout):       # from feet to single joints: same gait, more freedom
                e = g["lay"].expand(g["es"].x, f_max)
                lay = Layout(robot, g["lay"].mode, feedback)
                x = lay.encode(*(e[k][0] for k in ("off", "sin", "cos", "sin2", "cos2", "fb")), e["freq"][0], f_max)
                isl[i] = dict(label=g["label"], lay=lay, es=CMA(x, .06, 20, rng))
        until(share, isl, seconds, much, *n, 1.0)
    # the search mean and the best sample of every finalist
    cand = [(g, g["lay"].expand(x, f_max)) for g in isl for x in (g["es"].x, g["es"].best[1])]
    ex = {k: np.concatenate([e[k] for _, e in cand]) for k in cand[0][1]}
    found = choose(trial, ex, np.random.default_rng([seed, 1]))
    trial.close()
    w = max(range(len(cand)), key=lambda i: found[i][taste(robot, start)])
    g, best = cand[w][0], found[w]
    gait = {k: v[0].tolist() for k, v in pick(ex, w).items()}
    gait.update(score=best["score"], mode=g["lay"].mode, idea=g["label"], evals=evals, seconds=round(time.time() - t0, 1), history=hist, chosen=best)
    log(f"  {time.time() - t0:4.0f}s  done, {evals} walks tried; took '{g['label']}': in new worlds {best['flat']:.0%} kept walking"
        + (f", {best['bumps']:.0%} with bumps" if robot.terrain == "flat" else ""))
    if pool is not None:
        pool.append(gait)
    return gait


def taste(robot, start):
    """How finalists are compared. `rank` is what the results in validation/ and README.md were made with; `like` is the better question, see `choose`."""
    return "like" if start is not None or robot.supply else "rank"


def choose(trial, G_, rng, flat=40, bumpy=24, seconds=8.0):
    """Every gait in the same new worlds, as bad as the exam's but not the exam's. One dict per gait: the shares that kept walking, the
    hottest servo, and a rank. sturdy: nothing here says that the exam will go wrong."""
    r, E = trial.robot, EXAM
    I = trial.sims[0].run(G_, seconds)
    v = I["distance"] / seconds
    M = trial.rough(G_, seconds, flat, bumpy, rng)
    ok = ~M["fell"] & (M["distance"] > np.maximum(.3 * v[:, None] * seconds, .25 * r.height))
    a, b, f = ok[:, :flat].mean(1), ok[:, flat:].mean(1), flat_score(r, M, seconds)
    f = f.mean(1) + f.min(1)
    hot = np.maximum(I["torque_rms"], (M["torque_rms"] * M["strength"])[:, :flat].mean(1)) / r.full       # as the exam counts heat: see `hard`
    pace = np.minimum(v, np.median(M["distance"][:, :flat], 1) / seconds) / np.maximum(E["slow"][0], E["slow"][1] * max(r.size, r.height))
    warm = max(E["warm"], r.max_load + .03)                 # who asks for a hot sprint with --max-load gets one
    # sure of 90% in the exam needs a little more here; above that, the better walk wins
    slides = np.maximum(I["slip"] / np.maximum(v, .02) - .3, 0) + np.maximum(I["drag"] - .04, 0)      # just inside what `judge` puts up with
    rank = 10 * np.minimum(a, .97) + 10 * np.minimum(b, .97) - 100 * np.maximum(0, hot.max(1) - warm) - 20 * slides + 5 * np.minimum(pace, 1) + f
    fine = (a >= .95) & (b >= .95) & (hot.max(1) < warm) & (slides == 0) & (pace > 1)
    # the same without `f`, where the worst of 64 worlds outweighs nine of ten that walk, and a careful gait beats one that is as sturdy and twice as fast: what the exam asks, then the faster one
    typical = np.minimum(v, np.median(M["distance"][:, :flat], 1) / seconds)
    like = rank - f + 3 * fine + 2 * np.clip(typical / max(typical[fine].max() if fine.any() else typical.max(), 1e-6), 0, 1)
    return [dict(rank=round(float(rank[i]), 3), like=round(float(like[i]), 3), sturdy=bool(fine[i]), flat=round(float(a[i]), 3), bumps=round(float(b[i]), 3), hottest=round(float(hot[i].max()), 2),
                 score=round(float(f[i]), 3)) for i in range(len(v))]


def keep_best(robot, pool, seed, threads=None):
    """The best of these gaits in as many new worlds as the exam has, the same for all. A longer search is not always a better one: its last round is somewhat harder than the
    exam and teaches care, which costs speed, and the last step may lose what an earlier one had."""
    trial = Trial(robot, threads)
    found = choose(trial, {k: np.concatenate([as_batch(g)[k] for g in pool]) for k in (*WAVES, "fb", "freq")}, np.random.default_rng([seed, 2]), EXAM["worlds"], EXAM["few"])
    trial.close()
    w = max(range(len(pool)), key=lambda i: found[i]["like"])
    return w, found[w]


def practise(robot, walks, feedback, seed=0, threads=None, start=None, once=False, log=print):
    """Learn, then take the exam once. Whether to try again is decided on the selection worlds of `choose`: the exam's own worlds are drawn
    only at the end, so no gait can be picked because it was lucky there. A gait that is not sturdy gets up to two more tries, the last one
    twice as long; the sturdiest wins. What comes back is never worse in such worlds than `start` or than what the search had before its last round."""
    n, best, spent, tried, pool = walks or effort(robot), None, 0, 0, []
    if start is not None:
        pool.append({k: start[k] for k in (*WAVES, "fb", "freq", "mode")} | ({} if feedback else dict(fb=np.zeros((robot.nu, len(SIGNALS))).tolist())) | dict(idea="the gait you gave", chosen={}, history=[]))
    for k in range(1 if once else 3):
        gait = train(robot, n * (2 if k == 2 else 1), feedback, seed + 1000 * k, threads, start, log=log, pool=pool)
        c, spent, tried = gait["chosen"], spent + gait["seconds"], tried + gait["evals"]
        if best is None or c[taste(robot, start)] > best["chosen"][taste(robot, start)]:
            best = gait
        if pool and (start is not None or not c["sturdy"] and (once or k == 2)):
            w, c = keep_best(robot, pool, seed, threads)
            best = {**gait, **pool[w], "score": c["score"], "chosen": c}
            log(f"  best of {len(pool)} in {EXAM['worlds']} new worlds: '{best['idea']}'" + (", as it was" if start is not None and not w else ""))
        if c["sturdy"]:
            break
        if not once and k < 2:
            log("  not sturdy enough yet; trying again")
    best.update(seconds=round(spent, 1), evals=tried)       # all tries together: that is how long it took
    return best, *evaluate(robot, best, threads, payload=False)


def finish(robot, gait, res, threads=None, steer=True, log=print):
    """For a gait that walks: how much more it can carry, and how to steer it. Adds gait["drive"] and fills in `res`."""
    if res["verdict"] == "DOES NOT WALK":
        return
    res["spare_kg"], res["spare_kg_more"], res["spare_check"] = spare_weight(robot, gait, res["speed"], threads)
    loose = Sim(with_play(robot, robot.play, fine=False), threads)
    res["copies"] = weak_copies(robot, Own(gait), loose, res["speed"], np.random.default_rng(98))
    if steer:
        drive = learn_steering(robot, gait, threads, log=log)
        if drive:
            gait["drive"] = drive
            res["steering"] = {k: v for k, v in drive.items() if k != "waves"}
            res["steering"].update(test_ride(robot, gait, threads))
            if drive["turn"]:
                res["stop"] = stop_and_go(Own(gait), loose, res["speed"], np.random.default_rng(97))
        log("  steering: " + steer_text(res))
    loose.close()
    res.update(judge(robot, res))


def steer_text(res):
    """What the remote control can do, in words."""
    d = res.get("steering")
    if not d:
        return "only walks forward and stops"
    ways = ((d["back"], f"back {d['back_speed']:.2f} m/s", "go backwards"), (d["side"], f"sideways {d['side_speed']:.2f} m/s", "step sideways"),
            (d["turn"], f"turns {d['turn_rate']:.0f} deg/s", "turn"))
    cannot = " or ".join(no for ok, _, no in ways if not ok)
    can = ", ".join(yes for ok, yes, _ in ways if ok) or "only walks forward and stops"
    return (can + (f"; it did not learn to {cannot}" if cannot else "") + f"; {d['upright']} of {d['rides']} rides with random commands stayed up"
            + (". Careful: it may fall when the command changes" if d["upright"] < .9 * d["rides"] else ""))


def with_play(robot, degrees, fine=True):
    """The same robot with worn gears: between each motor and its link there is free travel that nothing drives."""
    r = copy.copy(robot)
    s = robot.spec.copy()
    for name in robot.names:
        j = s.joint(name)
        half = degrees / 2 * (1 if s.compiler.degree else math.pi / 180)
        s_ = j.parent.add_joint(name=name + "_play", type=mujoco.mjtJoint.mjJNT_HINGE, axis=j.axis, pos=j.pos, limited=1, range=[-half, half])
        s_.armature, s_.damping = j.armature * .02, [j.damping[0] * .01, 0, 0]
        s_.frictionloss, s_.stiffness = 0, [0, 0, 0]
    if fine:
        s.option.timestep, s.option.iterations, s.option.ls_iterations = .001, 50, 30
    m = r.model = s.compile()
    r.joint = m.actuator_trnid[:, 0].copy()
    r.qadr, r.dadr = m.jnt_qposadr[r.joint], m.jnt_dofadr[r.joint]
    free = m.jnt_dofadr.tolist().index(robot.fv)
    r.fq, r.fv = m.jnt_qposadr[free], m.jnt_dofadr[free]
    q = m.qpos0.copy()
    for j in range(robot.model.njnt):
        k, a = robot.model.joint(j), m.joint(robot.model.joint(j).name).qposadr[0] if robot.model.joint(j).name else r.fq
        q[a:a + len(k.qpos0)] = robot.home[k.qposadr[0]:k.qposadr[0] + len(k.qpos0)]
    r.home = q
    return r


def as_batch(gait, n=1):
    keys = (*WAVES, "fb", "freq") + (("D",) if "D" in gait else ())
    return {k: np.repeat(np.array(gait[k], float)[None], n, 0) for k in keys}


# ------------------------------------------------------------------ steering: one gait, driven like a toy car

def commands(stick, steps, start=(1, 0, 0, 1)):
    """stick: steps x P x 4 (forward -1..1, side -1..1, turn -1..1, go 0 or 1) -> what `Sim.run` takes. A command takes effect
    over 0.4 s, and a robot that also walks turns less sharply than one that turns on the spot."""
    now, out = np.tile(np.array(start, float), (stick.shape[1], 1)), []
    for want in stick[:steps]:
        now = now + np.clip(want - now, -CTRL_DT / .4, CTRL_DT / .4)
        out.append(np.stack([now[:, 0] - 1, now[:, 1], now[:, 2] * (1 - .6 * np.abs(now[:, 0])), now[:, 3]], 1))
    return np.array(out)


def steer_basis(robot, gait):
    """The changes to the joint waves that steering is made of: a dozen numbers about feet, not one per joint. The gait already swings
    every foot by some stride at some moment; keep the moment and the lift, and point the stride elsewhere, or move where the foot stands.
    Returns (even, odd), each k x 5 waves x joints. Even ones look the same in the mirror: faster, slower, backwards. Odd ones flip their
    sign in it, so that steering left is the mirror image of steering right. even[0] is `forward`, odd[0] `side`, odd[1] `turn`."""
    m, d, nf, nu = robot.model, mujoco.MjData(robot.model), len(robot.feet), robot.nu
    d.qpos[:] = robot.home
    mujoco.mj_forward(m, d)
    local = [d.xmat[b].reshape(3, 3).T @ (p - d.xpos[b]) for b, p, _ in robot.feet]
    d.qpos[robot.qadr] = np.clip(robot.home[robot.qadr] + np.array(gait["off"]), *robot.range.T)
    linked(m, d.qpos)
    mujoco.mj_forward(m, d)
    J, P = np.zeros((nf, 3, nu)), np.zeros((nf, 3))
    for i, ((b, _, _), v) in enumerate(zip(robot.feet, local)):
        at, lin = d.xpos[b] + d.xmat[b].reshape(3, 3) @ v, np.zeros((3, m.nv))
        mujoco.mj_jac(m, d, lin, None, at, b)
        J[i] = chained(m, lin, d.qpos)[:, robot.dadr]
        P[i] = at - d.subtree_com[robot.root]
    P /= max(np.abs(P[:, :2]).max(), 1e-6)
    own = np.abs(J).max(1) > 1e-6
    single = own.sum(0) == 1                                # a spine moves several feet at once
    own &= single
    inv = []
    for i in range(nf):
        A = J[i] * own[i]
        S = A @ A.T
        inv.append(A.T @ np.linalg.inv(S + (1e-6 * np.trace(S) + 1e-12) * np.eye(3)))
    W = np.array([gait[k] for k in WAVES], float)
    W[0] = 0
    swing = np.stack([W @ (J[i] * own[i]).T for i in range(nf)], 1)                      # wave x foot x (x, y, z)
    late = lambda w: np.stack([w[0], -w[2], w[1], -w[4], w[3]])                              # the same motion a quarter of a period later
    after, spine = late(swing), np.where(single, 0, W)
    x, y, one = P[:, 0], P[:, 1], np.ones(nf)
    left = np.sign(np.round(y, 3))
    X, Y, Z = np.eye(3)

    def move(moves, k, way, share):
        """Each foot's motion along axis k, sent along `way` instead."""
        return sum(np.outer(moves[:, i, k] * share[i], inv[i] @ way) for i in range(nf))

    def shift(h, way, share, size):
        """Wave h of every foot, in body heights."""
        D = np.zeros((5, nu))
        D[h] = sum(inv[i] @ way * share[i] for i in range(nf)) * size * robot.height
        return D

    even = [move(swing, 0, X, one) + spine, spine, move(swing, 2, Z, one), move(swing, 1, Y, one), move(after, 0, X, one), move(after, 2, Z, one),
            move(swing, 0, X, x), move(swing, 2, Z, x), shift(0, X, one, .3), shift(0, Y, left, .3), shift(0, Z, one, .3), shift(0, Z, x, .3)]
    odd = [move(swing, 0, Y, one), move(swing, 0, Y, x) - move(swing, 0, X, y), move(swing, 0, X, y), move(after, 0, Y, one), move(after, 0, Y, x),
           move(after, 0, X, y), move(swing, 2, Z, y), move(swing, 0, Y, np.abs(y)), shift(0, Y, one, .3), shift(0, Y, x, .3), shift(0, Z, y, .3), shift(0, X, y, .3)]
    same, other = (odd, even) if gait.get("mode") == "together" else (even, odd)             # half a step later is the mirror image, or not
    for h in (1, 2):                                        # sway
        same.append(shift(h, Y, one, .15))
        other += [shift(h, Y, left, .15), shift(h, X, one, .15)]
    for j in np.flatnonzero(~single):                       # a spine can bend into the curve
        if robot.twin[j] == j and robot.twin_sign[j] < 0:
            D = np.zeros((5, nu))
            D[0, j] = .3
            odd.append(D)
    return np.array(even), np.array(odd)


def twists(robot, sizes=(.07, .14, .21)):
    """Two legs without a joint that turns them can still turn: slide the feet in opposite directions while both are down. That happens twice
    per step cycle, so it takes the second wave. When exactly both are down depends on the gait: eight moments to choose from."""
    J = [j * (np.abs(j).max(0) > 1e-6) for j in np.array(robot.jac)]
    y = np.sign([p[1] - robot.com0[1] for _, p, _ in robot.feet])
    way = sum(j.T @ np.linalg.solve(j @ j.T + 1e-9 * np.eye(3), np.array([s, 0, 0])) for j, s in zip(J, y)) * robot.height
    out = np.zeros((len(sizes), 8, 5, robot.nu))
    for k, size in enumerate(sizes):
        for i in range(8):
            out[k, i, 3], out[k, i, 4] = way * size * math.cos(i * math.pi / 4), way * size * math.sin(i * math.pi / 4)
    return out.reshape(-1, 5, robot.nu)


def joint_basis(robot, mode, odd):
    """The same two kinds of change, joint by joint: more numbers, more freedom. For two legs, where it matters what the hips and ankles do
    and not only where the foot goes."""
    amp = np.minimum((robot.range[:, 1] - robot.range[:, 0]) / 2, 1.0)
    off = np.minimum(np.minimum(robot.range[:, 1], 1), np.minimum(-robot.range[:, 0], 1)).clip(.1)
    half = np.array([1, -1, -1, 1, 1]) if mode == "alternate" else np.ones(5)
    out = []
    for j, t in enumerate(robot.twin):
        for h in range(5):
            D = np.zeros((5, robot.nu))
            D[h, j] = off[j] * .5 if h == 0 else amp[j] * (.5 if h < 3 else .3)
            if robot.symmetric and mode != "free" and t >= 0:
                f = robot.twin_sign[j] * half[h] * (-1 if odd else 1)
                if t < j or (t == j and f < 0):
                    continue
                D[h, t] = f * D[h, j]
            out.append(D)
    return np.array(out)


STEER = dict(sigma=.12, pop=12, worlds=4, seconds=3.0, back=14, turn=10)       # the search: `back` and `turn` are its two rounds


def learn_steering(robot, gait, threads=None, seed=77, log=print):
    """Teach a walking robot to go backwards, turn and step sideways, then find how hard it may do each: every command must work, both
    ways, in 16 changed worlds and without cooking a servo. Returns what goes into gait["drive"]."""
    if len(robot.feet) < 2:
        return None
    t0, rng = time.time(), np.random.default_rng(seed)
    tell = lambda text: log(f"  {time.time() - t0:4.0f}s  steering: {text}")
    tell("it walks; now it learns to go back, turn and step sideways. Usually half a minute to two minutes, on two legs three to six")
    even, odd = steer_basis(robot, gait)
    start = np.stack([even[0], odd[0], odd[1]])
    D = start.copy()
    trial, L = Trial(robot, threads), max(robot.height, .05)
    tied = robot.symmetric and gait.get("mode", "free") != "free"
    ahead, legs2 = (1, 0, 0, 1), len(robot.feet) < 4

    def test(sticks, Ds, n, sec, walking):
        """Every stick with its D, in n worlds. walking: it does something else first, and in every world the command comes at another moment of
        the step, because a robot can fall over the change itself: it walks ahead, or stands, or goes the other way. dx, dy and yaw come back
        per second since the command."""
        lead = np.array([50 + int(50 / gait["freq"] * (.618 * i % 1)) for i in range(n)]) if walking else np.zeros(n, int)
        steps = lead.max() + int(round(sec / CTRL_DT))
        G_ = as_batch(gait, len(sticks))
        G_["D"] = np.array(Ds)
        want = np.array(sticks, float)
        other = np.where((want[:, 1:3] != 0).any(1, keepdims=True), want * [1, -1, -1, 1], ahead)
        before = np.stack([np.tile(ahead, (len(want), 1)), np.zeros_like(want), other], 1)[:, np.arange(n) % 3]
        st = np.where((np.arange(steps)[:, None] < lead)[:, None, :, None], before, want[None, :, None])
        worlds_ = np.random.default_rng(rng.integers(1 << 30))
        if walking:                                         # with every fault of the exam, nudge included
            M = trial.rough(G_, steps * CTRL_DT, n, 0, worlds_, sticks=np.broadcast_to(st, (steps, len(sticks), n, 4)), since=lead)
        else:
            M = trial.run(G_, steps * CTRL_DT, n, worlds_, 1.0, drive=commands(st.reshape(steps, -1, 4), steps).reshape(steps, len(sticks), n, 4), since=lead)
        for q in ("dx", "dy", "yaw"):
            M[q] = M[q] / ((steps - lead) * CTRL_DT)
        M["live"] = M["seconds"] / (steps * CTRL_DT)
        return M

    speed = max(float(np.median(test([ahead], [D], 16, 5.0, legs2)["dx"][0])), 1e-6)
    turn_to = math.radians(np.clip(150 * speed / L, 20, 60))         # what is worth reaching: beyond this it gets no more points

    def value(M, sticks):
        """Did the body do what the stick said? 1 = fully, minus falling, wandering off and hot servos. One number per stick."""
        st = np.array(sticks)[:, None]
        wv, wy, wr = st[..., 0] * speed * .8, st[..., 1] * speed * .5, st[..., 2] * turn_to * (1 - .6 * np.abs(st[..., 0]))
        got, size = [], []
        for have, want, unit in ((M["dx"], wv, speed), (M["dy"], wy, speed), (M["yaw"], wr, turn_to)):
            asked = np.abs(want) > 1e-9
            curve = (np.abs(st[..., 0]) > 0) & (np.abs(st[..., 2]) > 0) & (unit is not turn_to)       # in a curve x and y are not straight
            f = np.where(asked, np.clip(have / np.where(asked, want, 1), -1, 1), -np.minimum(np.abs(have) / unit, 1.5))
            got.append(np.where(curve, 0, f))
            size.append(np.where(curve, 0, asked))
        idle = .5 * sum(got) if legs2 else 1 + sum(got)     # told to do nothing: a point for doing nothing. On two legs that is no virtue
        f = np.where(sum(size) > 0, sum(got) / np.maximum(1, sum(size)), idle)
        f = f + 2 * M["live"] - 2 - .5 * M["tilt"] - .5 * M["slip"] / L - M["drag"]
        load = M["torque_rms"] / robot.full
        if legs2:                                           # gentle motions fall less often, so here every world counts by itself
            over = np.maximum(0, load - max(.40, robot.max_load + .02))
            f = f - 10 * over.max(2) - 5 * over.mean(2)
            return .6 * f.mean(1) + .4 * f.min(1)
        # heat as the exam below sees it: averaged over the worlds. Judged world by world, standing still would win
        over = np.maximum(0, load.mean(1) - max(.38, robot.max_load + .02))
        return .6 * f.mean(1) + .4 * f.min(1) - 10 * over.max(1) - 5 * over.mean(1)

    def search(jobs, rounds, what):
        """Each job tunes one row of D. Jobs that do not need each other share the simulations."""
        pop, said = 16 if legs2 else STEER["pop"], time.time()
        for j in jobs:
            if not tied:                                    # no mirror to rely on: any change goes, and practise both ways
                j["B"] = np.concatenate([j["B"], even if j["c"] else odd])
                j["sticks"] = j["sticks"] + [(a, -b, -t, g) for a, b, t, g in j["sticks"] if b or t]
            j["x0"] = np.eye(len(j["B"]))[j["start"]]
            if legs2:
                first, j["B"] = D[j["c"]].copy(), joint_basis(robot, gait.get("mode", "free"), j["c"] > 0)
                j["x0"] = np.linalg.lstsq(j["B"].reshape(len(j["B"]), -1).T, first.ravel(), rcond=None)[0]
            j["es"] = CMA(j["x0"], .1 if legs2 else STEER["sigma"], pop, rng)
        for k_ in range(rounds):
            if time.time() - said > 30:                     # nobody should wonder whether it hangs
                said = time.time()
                tell(f"{what}, round {k_} of {rounds}")
            sticks, Ds = [], []
            for j in jobs:
                j["X"] = j["es"].ask()
                for x in j["X"]:
                    E = D.copy()
                    E[j["c"]] = np.tensordot(x, j["B"], 1)
                    sticks += j["sticks"]
                    Ds += [E] * len(j["sticks"])
            f, i = value(test(sticks, Ds, STEER["worlds"], STEER["seconds"], k_ >= .4 * rounds), sticks), 0
            for j in jobs:
                k = len(j["sticks"])
                q = f[i:i + pop * k].reshape(pop, k)
                i += pop * k
                j["es"].tell(j["X"], .5 * q.mean(1) + .5 * q.min(1) - .005 * ((j["X"] - j["x0"]) ** 2).sum(1))
        for j in jobs:
            D[j["c"]] = np.tensordot(j["es"].x, j["B"], 1)

    def attempt():
        D[:] = start
        search([dict(c=0, B=even, start=0, sticks=[(-1, 0, 0, 1), (0, 0, 0, 1)])], STEER["back"] * (3 if legs2 else 1), "going back")
        if legs2 and tied:                                  # which twist turns this gait best?
            sticks, T = [(0, 0, 1, 1), (1, 0, 1, 1)], [start[2], *twists(robot)]
            Ds = [np.stack([D[0], D[1], t]) for t in T for _ in sticks]
            f = value(test(sticks * len(T), Ds, 8, STEER["seconds"], True), sticks * len(T)).reshape(-1, len(sticks))
            D[2] = T[int(np.argmax(f.mean(1) + f.min(1)))]
        search([dict(c=1, B=odd, start=0, sticks=[(0, 1, 0, 1)]), dict(c=2, B=odd, start=1, sticks=[(0, 0, 1, 1), (1, 0, 1, 1)] + [(-1, 0, 1, 1)] * (not legs2))], STEER["turn"] * (4 if legs2 else 1), "turning and stepping sideways")

        # how hard may it do each: full strength first, less only if that fails
        n, sec, hot = 32, 5.0, max(.42, robot.max_load + .05)
        out = dict(back=0.0, side=0.0, turn=0.0, back_speed=0.0, side_speed=0.0, turn_rate=0.0, curve_rate=0.0)
        ways = dict(back=[(-1, 0, 0, 1)], side=[(0, 1, 0, 1), (0, -1, 0, 1)], turn=[(0, 0, 1, 1), (0, 0, -1, 1), (1, 0, 1, 1), (1, 0, -1, 1)])
        for scales in ((1,), (.85, .7, .5, .35), (.25, .15)):
            todo = [(k, name) for k in scales for name in ways if not out[name]]
            if not todo:
                break
            sticks, Ds = [ahead], [D]
            for k, name in todo:
                for s in ways[name]:
                    E = D.copy()
                    E[1:] *= k
                    sticks.append((-k, 0, 0, 1) if name == "back" else s)
                    Ds.append(E)
            M, i = test(sticks, Ds, n, sec, True), 1
            load = (M["torque_rms"].mean(1) / robot.full).max(1)
            vx, vy, vr = (np.median(M[q], 1) for q in ("dx", "dy", "yaw"))
            falls = M["fell"].mean(1)
            if tied:                                        # left and right are mirror images: count them together
                falls = np.array([np.mean([falls[l] for l, s in enumerate(sticks) if (s[0], abs(s[1]), abs(s[2])) == (q[0], abs(q[1]), abs(q[2]))
                                           and (Ds[l] == Ds[c]).all()]) for c, q in enumerate(sticks)])
            ok = (falls <= 1 / n) & (load < max(hot, load[0]))      # no hotter than walking ahead in the same worlds
            for k, name in todo:
                js = np.arange(i, i + len(ways[name]))
                i += len(js)
                if out[name] or not ok[js].all():
                    continue
                if name == "back":
                    if -vx[js[0]] > .25 * k * speed:
                        out.update(back=k, back_speed=float(-vx[js[0]]))
                elif name == "side":
                    go = float(min(vy[js[0]], -vy[js[1]]))
                    if go > min(.15 * speed, .04) and np.abs(vx[js]).max() < .8 * go:
                        out.update(side=k, side_speed=go)
                else:
                    rate = np.degrees(vr[js]) * [1, -1, 1, -1]
                    if rate[:2].min() > 4 and rate[2:].min() > 2:
                        out.update(turn=k, turn_rate=float(rate[:2].min()), curve_rate=float(rate[2:].min()))
        # a hand on the stick also goes back and turns at once: only as far back as that holds
        if out["back"] and out["turn"]:
            E, shares = D * np.array([1, out["side"], out["turn"]])[:, None, None], (1, .7, .5, .35)
            sticks = [(-out["back"] * k, 0, s, 1) for k in shares for s in (1, -1, 0)]
            M = test(sticks, [E] * len(sticks), n, sec, True)
            falls, vx = M["fell"].mean(1).reshape(-1, 3)[:, :2], -np.median(M["dx"], 1)[2::3]
            fine = [i for i in range(len(shares)) if (falls[i].mean() if tied else falls[i].max()) <= 1 / n and vx[i] > .25 * shares[i] * out["back"] * speed]
            out.update(back=round(out["back"] * shares[fine[0]], 3), back_speed=float(vx[fine[0]])) if fine else out.update(back=0.0, back_speed=0.0)
        got = [min(out["back_speed"] / speed / .8, 1), min(out["side_speed"] / speed / .5, 1), min(math.radians(out["turn_rate"]) / turn_to, 1)]
        return (sum(g > 0 for g in got), sum(got)), out, D.copy()

    best = attempt()
    if best[0][0] < 3:                                      # a direction is missing: one more try from the start
        tell("a direction is missing, one more try")
        best = max(best, attempt(), key=lambda b: b[0])
    trial.close()
    _, out, D = best
    D[1] *= out["side"]
    D[2] *= out["turn"]
    if not steers(dict(drive=out)):
        D[:] = 0
    out["waves"], out["seconds"] = np.round(D, 5).tolist(), round(time.time() - t0, 1)
    return out


def test_ride(robot, gait, threads=None, seed=4242, n=64, seconds=20.0):
    """A child with the remote control: a new random command every 1.5 s, in changed worlds. How many rides end on its feet?"""
    dr, rng = gait["drive"], np.random.default_rng(seed)
    keys = [(1, 0, 0, 1), (0, 0, 0, 0)] + [(-dr["back"], 0, 0, 1)] * (dr["back"] > 0)
    keys += [(v, 0, s, 1) for v in (0, 1) for s in (1, -1)] * (dr["turn"] > 0) + [(0, s, 0, 1) for s in (1, -1)] * (dr["side"] > 0)
    keys += [(-dr["back"], 0, s, 1) for s in (1, -1)] * (dr["back"] > 0 and dr["turn"] > 0)
    steps = int(round(seconds / CTRL_DT))
    pick_ = rng.integers(len(keys), size=(steps // 75 + 1, n))
    stick = np.array(keys, float)[np.repeat(pick_, 75, 0)]
    trial = Trial(robot, threads)
    G_ = as_batch(dict(gait, D=dr["waves"]), n // 4)        # n / 4 rides, each in 4 worlds
    M = trial.run(G_, seconds, 4, rng, 1.0, False, .03, noise=.01, drive=commands(stick[:, :n // 4], steps))
    trial.close()
    return dict(rides=n, upright=int((~M["fell"]).sum()))


def spare_weight(robot, walker, speed, threads=None, seed=99):
    """How much can be strapped on top of its trunk before it gives up? Every step in worlds with all faults, and the answer once more in new ones.
    speed: without load, m/s. Returns kg, whether it might be more, and how the last check went."""
    walker, E, rng = walker_for(walker), EXAM, np.random.default_rng(seed)
    sim = Sim(with_play(robot, robot.play, fine=False), threads)
    m0, b = robot.model, robot.root
    d = mujoco.MjData(m0)
    d.qpos[:] = robot.home
    mujoco.mj_forward(m0, d)
    top = max(d.geom_xpos[g][2] + (d.geom_xpos[g][2] - lowest(m0, d, g)) for g in range(m0.ngeom) if m0.geom_bodyid[g] == b)
    at = robot.R0.T @ (np.array([*d.xipos[b][:2], top + .02]) - d.xpos[b])         # in the trunk's own frame

    def holds(shares, n):
        W = [m for k in shares for m in worlds(sim.r, n, rng)]
        for i, m in enumerate(W):
            old, more = m.body_mass[b], shares[i // n] * robot.mass
            away = at - m.body_ipos[b]
            m.body_ipos[b] += away * more / (old + more)
            m.body_inertia[b] += old * more / (old + more) * (away @ away)
            m.body_mass[b] = old + more
        M = hard(walker, sim, len(W), rng, models=W)
        ok = walked(M, speed, robot.height).reshape(-1, n)
        half = np.median(M["distance"].reshape(-1, n), 1) >= .5 * speed * E["seconds"]
        heat = M["load"].reshape(-1, n, robot.nu).mean(1).max(1)
        return ok.sum(1), half & (heat <= max(E["warm"], robot.max_load + .03))

    n, check = E["load_worlds"], (0, 0)
    kept, fine = holds(E["loads"], n)
    good = (kept >= n - 1) & fine
    i = len(good) if good.all() else int(np.argmin(good))           # the steps before the first one that fails
    while i:
        kept, fine = holds(E["loads"][i - 1:i], E["load_check"])
        check = (int(kept[0]), E["load_check"])
        if kept[0] >= E["clean"] * check[1] and fine[0]:
            break
        i -= 1
    sim.close()
    return (E["loads"][i - 1] if i else 0.0) * robot.mass, i == len(E["loads"]), dict(walked=check[0], worlds=check[1])


# ------------------------------------------------------------------ power

PACKS = (.5, 1.0, 1.5, 2.2, 3.3, 5.0, 8.0)      # Ah, common sizes
C_RATE = 15.0               # a small lithium pack gives this many times its capacity in amps for a moment, whatever the label promises


def cells_for(volts):
    """Lithium cells in series: even an empty pack must be above what the regulator needs."""
    return next(c for c in range(2, 20) if 3.3 * c > volts + .7)


def divider(full):
    """Battery volts for each volt at the Arduino's pin, so that a full battery (so many volts) gives less than 3.3 V: safe for every board."""
    return next(k for k in range(2, 30) if full / k < 3.2)


# Volts per cell, while it walks, at which the sketch stops. Below that a rechargeable cell is harmed; the others have little left to give. The usual figures, not measured by us
EMPTY = {"lipo": 3.3, "li-ion": 3.3, "life": 2.8, "nimh": 1.0, "nicd": 1.0, "alkaline": .9, "9v": 6.5}


def named_supply(text):
    """What --power named, for whoever has to buy and wire it. None: nothing was named.
    name, way: in words. lithium: it can burn. straight: no regulator between. cells: None for an adapter or a power bank. low: volts at which the sketch stops. full: volts when charged."""
    sup = supply_asked(text)[1]
    if not sup:
        return None
    s, b = sup["source"], sup["between"]
    name, way = sup["read"].split(", ", 1)
    n, each = s["cells"], EMPTY.get(s["kind"])
    return dict(name=name, way=way, kind=s["kind"], size=s["size"], cells=n, each=each, low=round(n * each, 1) if n else 0.0, empty=s["volts"][0], full=s["volts"][1], lithium=s["kind"] in ("lipo", "li-ion", "life"),
                between=b, straight=b["kind"] not in ("buck", "bec", "boost"), sup=sup)


def power_plan(robot, amps, amps_max):
    """What the servos draw while they walk, and what has to feed them. None for a robot with its own motors.
    Nobody agrees what a cheap servo draws just to turn, so currents come as a range; regulator and battery are chosen for its upper end.
    `amps` is motor current. A servo that pushes slowly takes less than that from its supply, so this errs on the safe side."""
    if robot.amps is None:
        return None
    volts = {robot.servos[n].get("volts") for n in robot.names}
    if len(volts) != 1 or None in volts:
        return None
    v = volts.pop()
    stalled = float(robot.amps.sum())
    idle = np.array([idle_share(robot.servos[n]) for n in robot.names]).T @ robot.amps / stalled        # least, most
    mid = idle.mean()
    span = lambda a: [round(float(stalled * (i + (1 - i) * max(0, a / stalled - mid) / (1 - mid))), 2) for i in idle]
    walking, peak = span(amps), span(amps_max)
    top = max(amps_max, peak[1])
    need = min(max(top, walking[1] / .7, .55 * stalled), stalled)      # as quick_power
    need = math.ceil(need) if need > 2 else math.ceil(need * 2) / 2
    cells = cells_for(v)
    from_pack = lambda a: v * a / .85 + 1.5                         # regulator losses, and a small computer
    watts, hardest = from_pack(amps), from_pack(top) / (3.3 * cells)        # the pack gives most amps when nearly empty
    grams = lambda ah: 3.7 * cells * ah / 130 * 1000 + 10           # 130 Wh per kg, and the leads
    packs = [dict(mah=int(round(ah * 1000)), grams=int(round(grams(ah), -1)), minutes=int(round(.8 * 3.7 * cells * ah / watts * 60)),
                  c=round(hardest / ah, 1)) for ah in PACKS if hardest / ah <= C_RATE]
    ten = max(watts / 6 / .8 / (3.7 * cells), hardest / C_RATE)     # Ah for ten minutes that can also give the peak
    return dict(volts=v, walking=round(float(amps), 2), peak=round(float(amps_max), 2), walking_range=walking, peak_range=peak, all_stalled=round(stalled, 1), regulator=need, cells=cells,
                watts=round(watts, 1), battery_peak=round(hardest, 1), packs=packs, ten_minutes=dict(mah=int(round(ten * 1000, -1)), grams=int(round(grams(ten), -1))),
                estimated=any(stall_amps(robot.servos[n])[1] for n in robot.names))


def weights(robot):
    """Where the kilograms are: servos, legs, trunk."""
    m = robot.model
    sv = [robot.servos[n] for n in robot.names]
    if any(s.get("keep_mass") for s in sv):
        return None
    trunk = float(m.body_mass[robot.root]) - sum(s["mass"] for n, s in zip(robot.names, sv) if m.body_parentid[m.jnt_bodyid[m.joint(n).id]] == robot.root)
    servos = sum(s["mass"] for s in sv)
    return dict(servos=servos, trunk=trunk, limbs=robot.mass - servos - trunk)


# ------------------------------------------------------------------ what a battery really gives

# find_supply, under_load and power_check say the same as web/power.js in the browser: when you change one, change the other. The keys of their answers are
# explained at the top of that file. The servos are not simulated here: volts and amps have to fit together, that is all.
# Volts per cell without load, resistance, amps, what regulators and wires take, each with its basis and source: good, middle and bad examples.
# power.json, written by web/make_servos.py: do not edit here
POWER = {
    "about": "What supplies really give. Volts per cell without load: [nearly empty, in use, just charged or new]. ohms and amps per cell or per supply: [good, middle, bad] for ohms, [bad, middle, good] for amps, for some seconds. basis: measured, sheet (the maker says so) or estimate; `from` names the sources below, all opened on 25 Dec 2026. Middle values are our choice inside what the sources show. Servo numbers are not here: they are in servos.json. Read by power.js and power.py.",
    "checked": "2026-12-25",
    "cells": {
        "alkaline AA": {"name": "alkaline AA", "volts": [1.2, 1.33, 1.6], "ohms": [0.12, 0.17, 0.3], "amps": [1, 2, 3], "basis": "measured", "ah": [[0.2, 2], [0.5, 1.25], [1, 0.72], [2, 0.29], [3, 0.11]], "from": ["duracell-aa", "energizer-aa", "powerstream-aa"]},
        "alkaline AAA": {"name": "alkaline AAA", "volts": [1.2, 1.33, 1.6], "ohms": [0.15, 0.21, 0.4], "amps": [0.5, 1, 2], "basis": "measured", "ah": [[0.2, 0.61], [0.5, 0.41], [1, 0.21], [2, 0.07]], "from": ["duracell-aaa"]},
        "nimh AA": {"name": "NiMH AA", "volts": [1.15, 1.27, 1.4], "ohms": [0.026, 0.035, 0.11], "amps": [3, 5, 10], "basis": "measured", "mah": 1900, "true_mah": 2600, "from": ["eneloop", "lloytron", "stefanv"]},
        "nimh AAA": {"name": "NiMH AAA", "volts": [1.15, 1.27, 1.4], "ohms": [0.05, 0.08, 0.2], "amps": [1, 2, 4], "basis": "estimate", "mah": 750, "true_mah": 1000, "from": ["eneloop"]},
        "nimh sub-C": {"name": "NiMH", "volts": [1.15, 1.25, 1.4], "ohms": [0.005, 0.008, 0.03], "amps": [15, 25, 40], "basis": "sheet", "mah": 2400, "true_mah": 5000, "from": ["sub-c"]},
        "nicd sub-C": {"name": "NiCd", "volts": [1.15, 1.25, 1.4], "ohms": [0.005, 0.008, 0.03], "amps": [10, 20, 40], "basis": "estimate", "mah": 1500, "true_mah": 2400, "from": ["sub-c"]},
        "9v": {"name": "9 V block", "volts": [7, 8.2, 9.6], "ohms": [4.2, 9, 15], "amps": [0.1, 0.3, 0.5], "basis": "measured", "ah": [[0.05, 0.43], [0.1, 0.31], [0.2, 0.18], [0.5, 0.018]], "from": ["panasonic-9v", "duracell-9v"]},
        "li-ion": {"name": "18650", "volts": [3.2, 3.65, 4.2], "ohms": [0.03, 0.08, 0.25], "amps": [1.5, 5, 10], "basis": "measured", "mah": 2500, "true_mah": 3600, "from": ["18650-list", "ncr18650b", "25r", "ultrafire"]},
        "li-ion strong": {"name": "18650 for high current", "volts": [3.2, 3.65, 4.2], "ohms": [0.018, 0.033, 0.045], "amps": [10, 20, 25], "basis": "measured", "mah": 2500, "true_mah": 3000, "from": ["25r"]},
        "li-ion false": {"name": "18650 with a false label", "volts": [3.2, 3.65, 4.2], "ohms": [0.15, 0.25, 0.35], "amps": [1, 1.5, 2], "basis": "measured", "mah": 600, "true_mah": 3600, "from": ["ultrafire"]},
        "lipo": {"name": "LiPo", "volts": [3.4, 3.75, 4.2], "ohms": [0.007, 0.015, 0.045], "amps": [6, 16, 30], "basis": "estimate", "per_ah": True, "mah": 2000, "from": ["lipo-heli", "lipo-oscar", "lipo-ma"]},
        "life": {"name": "LiFe", "volts": [3, 3.22, 3.5], "ohms": [0.025, 0.05, 0.1], "amps": [5, 12, 25], "basis": "estimate", "per_ah": True, "mah": 2000, "from": ["a123"]},
    },
    "per_ah": "For LiPo and LiFe the resistance falls with size: ohms / Ah and amps x Ah (the honest C rating). A label below that counts, a label above it does not.",
    "holders": {
        "AA": {"ohms": [0.01, 0.04, 0.065], "basis": "estimate", "from": ["stefanv"], "note": "Contacts and springs, per cell."},
        "18650": {"ohms": [0.003, 0.02, 0.05], "basis": "estimate", "from": ["holder-18650"], "note": "Per cell. The good end is measured."},
        "9v": {"ohms": [0.05, 0.1, 0.2], "basis": "estimate", "from": []},
        "pack": {"ohms": [0.003, 0.006, 0.02], "basis": "estimate", "from": ["awg"], "note": "Lead and plug of a whole pack."},
    },
    "supplies": {
        "powerbank": {"name": "power bank", "volts": 5.1, "ohms": [0.19, 0.3, 0.5], "amps": 2.1, "true": [0.5, 1.05, 1.1], "burst": 1.1, "basis": "measured", "from": ["bank-techarmor", "bank-blitzwolf", "usb-cables"], "yield": 0.65, "note": "With its USB cable. Switches off above its limit, and by itself when the robot rests for half a minute."},
        "charger": {"name": "USB charger", "volts": 5.1, "ohms": [0.19, 0.3, 0.6], "amps": 2, "true": [0.4, 0.75, 1.1], "burst": 1.1, "basis": "measured", "from": ["charger-2a", "adapter-2a", "usb-cables"]},
        "adapter": {"name": "wall adapter", "volts": None, "ohms": [0.05, 0.1, 0.25], "amps": None, "true": [0.4, 0.8, 1.1], "burst": 1.1, "basis": "measured", "from": ["adapter-2a", "usb-cables"]},
        "bench": {"name": "lab or PC supply", "volts": None, "ohms": [0.01, 0.03, 0.1], "amps": None, "true": [0.8, 1, 1], "burst": 1, "basis": "estimate", "from": []},
        "usb": {"name": "USB port", "volts": 5, "ohms": [0.19, 0.3, 0.6], "amps": 0.5, "true": [0.8, 1, 2], "burst": 1.2, "basis": "estimate", "from": ["uno-forum", "usb-cables"]},
        "arduino": {"name": "5 V pin of the Arduino", "volts": 5, "ohms": [0.3, 0.5, 1], "amps": 0.5, "true": [0.2, 0.9, 1], "burst": 1.2, "basis": "estimate", "from": ["uno-forum"]},
    },
    "between": {
        "about": "true: share of the printed amps that lasts, [bad, middle, good]. burst: share for a tenth of a second. drop: volts that the input must be above the output.",
        "buck": {"name": "step-down converter", "true": [0.4, 0.65, 0.9], "burst": 0.9, "drop": [0.6, 1.5, 2], "efficiency": 0.85, "basis": "measured", "from": ["lm2596", "xl4015", "xh-m404"]},
        "bec": {"name": "BEC", "true": [0.7, 0.85, 1], "burst": 1.5, "drop": [0.6, 1.5, 2], "efficiency": 0.85, "basis": "estimate", "from": ["ubec-adafruit", "ubec-hobbywing"]},
        "boost": {"name": "step-up converter", "true": [0.3, 0.5, 0.9], "burst": 1, "drop": [0, 0, 0], "efficiency": 0.8, "basis": "estimate", "from": []},
        "arduino": {"name": "Arduino", "amps": 0.5, "volts": 5, "true": [0.2, 0.9, 1], "burst": 1.2, "drop": [1, 1.5, 2], "efficiency": 0, "basis": "estimate", "from": ["uno-forum"]},
        "breadboard": {"name": "breadboard", "ohms": [0.1, 0.2, 0.6], "amps": 1, "basis": "estimate", "from": ["breadboard", "awg"], "note": "Four contacts and two thin jumper wires of 20 cm. Loose or worn contacts are far worse."},
    },
    "wires": {
        "usual": {"ohms": [0.01, 0.03, 0.08], "basis": "estimate", "from": ["awg", "pca9685"], "note": "30 cm of 22 AWG, two plugs, the terminals of a servo board. The servo's own lead is not counted: it is already in its measured torque and amps."},
        "awg": {"12": [0.0052, 41], "14": [0.0083, 32], "16": [0.0132, 22], "18": [0.0209, 16], "20": [0.0333, 11], "22": [0.0529, 7], "24": [0.0842, 3.5], "26": [0.1339, 2.2], "28": [0.2129, 1.4], "30": [0.3385, 0.86]},
        "awg_from": ["awg"],
        "awg_note": "Ohms per meter of one conductor, and amps in open air.",
    },
    "servo_volts": {
        "about": "The most a servo may get. Not in servos.json yet; volts_max there wins.",
        "MG996R": [6.6, "sheet", "towerpro-mg996r"],
        "MG995": [6.6, "sheet", "towerpro-mg995"],
        "MG90S": [6, "estimate", "towerpro-mg90s"],
        "MG92B": [6.6, "sheet", "towerpro-mg92b"],
        "DS3218": [6.8, "sheet", "ds3218"],
        "DS3225": [6.8, "sheet", "ds3225"],
        "DS3235": [7.4, "sheet", "ds3235"],
        "STS3215": [7.4, "sheet", "st3215"],
        "STS3215-12V": [12.6, "sheet", "st3215"],
        "XL330-M288": [6, "sheet", "xl330"],
        "XL430-W250": [12, "sheet", "xl430"],
        "SG90": [6, "sheet", "sg90"],
        "LX-16A": [8.4, "estimate", "lx-16a"],
        "STS3250": [12, "estimate", "sts3250"],
        "guess": [[6, 6], [6.8, 6.8], [7.6, 7.4], [12.6, 12]],
        "guess_note": "For all others, an estimate from the volts in the table: up to 6 V: 6, up to 6.8: 6.8, a 7.4 V servo: 7.4, a 12 V servo: 12. Never more than we know: a 2S LiPo is 8.4 V when full.",
    },
    "shares": {
        "stand": 0.15,
        "walk": [0.2, 0.28],
        "peak": [0.28, 0.39],
        "start": 0.9,
        "basis": "estimate",
        "note": "Share of the all-blocked amps, when quickPower is not given. Walk and peak: six trained robots in our simulation. Stand and start (all servos told to move at once, for a tenth of a second) are guesses.",
    },
    "sources": {
        "duracell-aa": {"url": "https://lygte-info.dk/review/batteries2012/Duracell%20Plus%20Power%20AA%20UK.html", "read": "Chart, one cell. At 0.3 Ah used: 1.14 V at 1 A, 0.99 V at 2 A, 0.89 V at 3 A. New: 1.30 V at 2 A. Until 1.0 V: 1.25 Ah at 0.5 A, 0.72 Ah at 1 A, 0.29 Ah at 2 A, 0.11 Ah at 3 A."},
        "energizer-aa": {"url": "https://files.batteryjunction.com/frontend/files/EN91.pdf", "read": "Maker's sheet: 150 to 300 milliohm when new. 1.4 Ah at 0.5 A down to 0.8 V."},
        "powerstream-aa": {"url": "https://powerstream.com/AA-tests.htm", "read": "Five alkaline brands at 2 A: 0.54 to 1.18 Ah."},
        "duracell-aaa": {"url": "https://lygte-info.dk/review/batteries2012/Duracell%20Ultra%20Power%20AAA%20UK.html", "read": "Chart, one cell. New: 1.22 V at 2 A. Until 1.0 V: 0.61 Ah at 0.2 A, 0.41 at 0.5 A, 0.21 at 1 A, 0.07 at 2 A. 114 milliohm at 1 kHz."},
        "eneloop": {"url": "https://lygte-info.dk/review/batteries2012/Eneloop%20AA%20BK-3MCCE%201900mAh%20(White)%202019%20UK.html", "read": "Charts, two cells. 1.29 V at 0.1 A, 1.14 V at 5 A, 1.02 V at 10 A; 26 to 33 milliohm by a 1 A step. Still 1.75 Ah at 5 A."},
        "stefanv": {"url": "https://www.stefanv.com/electronics/sanyo_eneloop.html", "read": "Four Eneloop as a pack at 1.2 A: 0.38 to 0.47 ohm; ordinary 2500 mAh cells 0.43 to 0.50 ohm. Higher than the bare cells above, so contacts and leads probably cost 0.03 to 0.07 ohm per cell (our inference)."},
        "lloytron": {"url": "https://lygte-info.dk/review/batteries2012/Lloytron%20AA%202700mAh%20B1025%20(Green-black)%20UK.html", "read": "Chart, two cells. Sold as 2700 mAh, gave 2.2 Ah. 1.10 V at 5 A, 0.95 V at 10 A."},
        "panasonic-9v": {"url": "https://lygte-info.dk/review/batteries9V/Panasonic%209V%20ProPower%20UK.html", "read": "Chart, one block. New: 9.0 V at 0.1 A, 8.7 V at 0.2 A, 7.5 V at 0.5 A. Until 6 V: 0.43 Ah at 0.05 A, 0.31 at 0.1 A, 0.18 at 0.2 A, 0.018 at 0.5 A."},
        "duracell-9v": {"url": "https://hallaweb.jlab.org/tech/Detectors/public_html/manuals/data_sheets-manuals/D-F/D/duracell/MN1604.pdf", "read": "Maker's sheet: 1.8 ohm at 1 kHz. Curves end at 0.1 A."},
        "ncr18650b": {"url": "https://lygte-info.dk/review/batteries2012/Panasonic%20NCR18650B%203400mAh%20(Green)%20UK.html", "read": "Chart, two cells. At 1 Ah used: 3.83 V at 0.2 A, 3.51 V at 5 A, so 0.065 ohm."},
        "18650-list": {"url": "https://lygte-info.dk/review/batteries2012/Common18650Summary%20UK.html", "read": "Chart of some 80 cells: 0.05 to 0.21 ohm, most 0.09 to 0.13."},
        "25r": {"url": "https://lygte-info.dk/review/batteries2012/Samsung%20INR18650-25R%202500mAh%20(Green)%20UK.html", "read": "Chart, two cells. At 1 Ah used: 3.78 V at 0.2 A, 3.42 V at 10 A, 3.16 V at 20 A, so 0.031 to 0.036 ohm."},
        "ultrafire": {"url": "https://lygte-info.dk/review/batteries2012/UltraFire%20SZ18650%209900mAh%20(Yellow)%20UK.html", "read": "Chart, three cells. Sold as 9900 mAh, gave 0.5 Ah. About 3.05 V at 3 A, dead at once at 5 A."},
        "holder-18650": {"url": "https://intofpv.com/t-18650-battery-holder-review?pid=163638", "read": "A good holder adds 2.6 milliohm per cell."},
        "lipo-heli": {"url": "https://www.rchelicopterfun.com/lipo-internal-resistance.html", "read": "New 5000 mAh cells 1 to 4 milliohm; a new 5100 mAh pack 1.4, which his formula turns into 30C; tiny 100 to 200 mAh cells about 150."},
        "lipo-oscar": {"url": "https://oscarliang.com/when-retire-lipo-battery", "read": "1500 mAh cells: under 10 milliohm great, 15 to 20 a little old, over 20 retire."},
        "lipo-ma": {"url": "https://library.modelaviation.com/article/battery-clinic-5", "read": "A 3200 mAh pack sold as 20C reached its heat limit near 60 A, which he calls fairly honest. A 1200 mAh pack is worth about 6C."},
        "a123": {"url": "https://lygte-info.dk/review/batteries2012/A123%20ANR26650M1A%202300mAh%20(Green)%20UK.html", "read": "Chart, two cells. Flat 3.25 V at 0.5 A, 2.85 to 3.1 V at 10 A. Sheet: 10 milliohm."},
        "sub-c": {"url": "https://asset.conrad.com/media10/add/160267/c1/-/en/000206026DS01/adatlap-206026-conrad-energy-nimh-sub-c-racing-pack-72v-2400mah-kapacitasu-tamiya-csatlakozos-akkupack.pdf", "read": "Sheet of the cell in a 7.2 V 2400 mAh pack: 5 to 7 milliohm at 1 kHz, 1.10 V average at 30 A, at most 20C."},
        "bank-techarmor": {"url": "https://lygte-info.dk/review/Review%20USB%20battery%20box%20Tech%20Armor%20Activ%20Power%2012000%20UK.html", "read": "5.2 V empty, 4.95 V at 2.3 A, off at 2.5 A. Goes off after 30 s below 70 mA. 12000 mAh inside gave 8000 mAh at 5 V."},
        "bank-blitzwolf": {"url": "https://lygte-info.dk/review/Review%20USB%20battery%20box%20Blitzwolf%20QC3%20power%20bank%2010000mAh%20BW-P3A%20UK.html", "read": "Port sold as 2.4 A gave 2.7 A. Off after about 30 s without load."},
        "charger-2a": {"url": "https://lygte-info.dk/review/USBpower%202A%20charger%20UK.html", "read": "Sold as 2 A; the tester calls 0.75 A realistic."},
        "adapter-2a": {"url": "https://lygte-info.dk/review/Power%20Mains%20adapter%205V%202A%20DC%20UK.html", "read": "Sold as 2 A: gave 2.2 A for a moment, 2 A for 14 minutes until too hot, 1.5 A for an hour."},
        "usb-cables": {"url": "https://cs.auckland.ac.nz/~pgut001/pubs/usb_cable.html", "read": "USB cables: good ones 0.07 to 0.15 ohm, common ones 0.2 to 0.35, bad ones 0.5 and more."},
        "uno-forum": {"url": "https://forum.arduino.cc/t/maximum-current-from-the-5v-pin/3246.md", "read": "Forum answers, not a maker's figure: no more than 500 mA from USB; 400 to 500 mA from the regulator because of heat."},
        "awg": {"url": "https://www.powerstream.com/Wire_Size.htm", "read": "Copper: 0.053 ohm per meter for 22 AWG, 0.134 for 26, 0.213 for 28. Chassis limits 7, 2.2 and 1.4 A."},
        "breadboard": {"url": "https://forum.digikey.com/t/breadboard-current-limitations-with-terminal-block-alternatives/38009", "read": "About 10 milliohm per contact on a new board, 0.14 ohm for his whole setup, 1 A as the limit."},
        "pca9685": {"url": "https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts.md", "read": "Servo power goes in at the terminal block, 5 to 6 V. No amps limit is given."},
        "lm2596": {"url": "https://protosupplies.com/product/lm2596s-adjustable-dc-dc-step-down-module/", "read": "Sold as 3 A. Tested: 1.5 A for long use, 2 A for a short time, up to 104 C. Output at most about 1.5 V below the input. 66 to 86% efficient."},
        "xl4015": {"url": "https://protosupplies.com/product/xl4015-adjustable-dc-dc-step-down-module/", "read": "Sold as 5 A. Tested: 4.5 A at most and over 90 C, 3 A in comfort. Can die from a sudden heavy load. Needs about 1.5 V more at the input."},
        "xh-m404": {"url": "https://protosupplies.com/product/xh-m404-adjustable-dc-dc-step-down-module/", "read": "XL4016 board, chip good for 8 A: 5 A for long use without a fan, about 8 A with one. 60 to 96% efficient."},
        "ubec-adafruit": {"url": "https://www.adafruit.com/product/1385", "read": "3 A UBEC at 3 A: 4.7 to 5.0 V. Wants 7 V at the input for 3 A. Sold as 5 A peak."},
        "ubec-hobbywing": {"url": "https://www.hobbywing.com/en/products/ubec-5a93", "read": "Maker: 5 A lasting, 15 A for an instant, switches off when overloaded or hot."},
        "towerpro-mg996r": {"url": "https://towerpro.com.tw/product/mg996r/", "read": "4.8 to 6.6 V."},
        "towerpro-mg995": {"url": "https://towerpro.com.tw/product/mg995-robot-servo-180-rotation/", "read": "4.8 to 6.6 V."},
        "towerpro-mg90s": {"url": "https://towerpro.com.tw/product/mg90s-3/", "read": "Operating voltage: 4.8 V. Torque is given at 4.8 and 6.6 V, speed at 4.8 and 6.0 V. We take 6.0."},
        "sg90": {"url": "https://www.rotorama.com/assets/docs/06885665af14e1ba2766bad887d15921/47744-1/sg90-manual-en.pdf", "read": "Shop's manual: 4.8 to 6 V. Says that a 2S LiPo straight to the servo destroys it."},
        "lx-16a": {"url": "https://cdn.robotshop.com/rbm/a5e9ab51-86bc-497b-adac-003de3088fb7/9/92896585-5e83-4c7c-a663-650b81e5978b/67e9729b_lx-16a-serial-bus-servo-user-manual.pdf", "read": "6 to 8.4 V, seen in search results only: the page did not open for us."},
        "sts3250": {"url": "https://openelab.io/products/feetech-sts3250-c001-ttl-servo", "read": "6 to 12 V, seen in search results only: the page did not open for us."},
        "towerpro-mg92b": {"url": "https://towerpro.com.tw/product/mg92b/", "read": "5.0 to 6.6 V."},
        "ds3218": {"url": "https://racer.lt/item/dsservo-ds3218mg-waterproof-20kg-high-speed-metal-gear-180-270-digital-servo-for-1-8-1-10-1-12-scale-rc-cars-20952.html", "read": "Shop: 4.8 to 6.8 V."},
        "ds3225": {"url": "https://cdn.shopify.com/s/files/1/0331/9994/7908/files/DS3225datasheet.pdf", "read": "Maker's sheet: 4.8 to 6.8 V."},
        "ds3235": {"url": "https://hajim.rochester.edu/me/sites/kelley/me240/DS3235-270_datasheet.pdf", "read": "Maker's sheet: 5 to 7.4 V."},
        "st3215": {"url": "https://docs.waveshare.com/ST3215_Servo", "read": "12 V type: 6 to 12.6 V. 7.4 V type: 4 to 7.4 V."},
        "xl330": {"url": "https://emanual.robotis.com/docs/en/dxl/x/xl330-m288/", "read": "3.7 to 6.0 V."},
        "xl430": {"url": "https://emanual.robotis.com/docs/en/dxl/x/xl430-w250/", "read": "6.5 to 12.0 V."},
    },
    "real": {
        "about": "Robots that people built and that walk, and what feeds their servos. supply: the same in words that findSupply reads; a test wants no 'no' and no 'danger' for any of them. group: micro (9 g size), standard (up to 1.3 N m), strong. What their builders say, not our measurement.",
        "robots": [{"n": 8, "servo": "MG90S", "group": "micro", "runs": "a 5 V 3 A converter", "who": "Sesame", "url": "https://github.com/dorianborian/sesame-robot/blob/main/hardware/bom/README.md", "body": "sesame", "supply": "2S 14500 800 mAh through a 5 V 3 A buck"}, {"n": 12, "servo": "SG90", "group": "micro", "runs": "a 3 A converter", "who": "a spider, its parts as a forum quotes them", "url": "https://forum.arduino.cc/t/1205260", "body": "spider12", "supply": "3S LiPo 3000 mAh through a 3 A buck set to 5 V"}, {"n": 12, "servo": "SG90", "group": "micro", "runs": "a 5 V 2.5 A charger, with dips", "who": "a spider with a Raspberry Pi", "url": "https://robotics.stackexchange.com/q/8787", "body": "spider12", "supply": "5 V 2.5 A charger"}, {"n": 12, "servo": "MG996R", "group": "standard", "runs": "a 9 A converter", "who": "SpotMicroESP32", "url": "https://github.com/michaelkubina/SpotMicroESP32", "body": "spotmicro", "supply": "2S LiPo 5200 mAh 30C through a 9 A buck set to 6.5 V"}, {"n": 18, "servo": "MG995", "group": "standard", "runs": "a 5 V 10 A supply", "who": "a hexapod from France", "url": "https://www.robot-maker.com/forum/topic/11753-mon-hexapode/", "body": "hexapod18", "supply": "5 V 10 A adapter"}, {"n": 18, "servo": "MG996R", "group": "standard", "runs": "two 20 A converters", "who": "a hexapod on the Arduino forum", "url": "https://forum.arduino.cc/t/1157351", "body": "hexapod18", "supply": "4S LiPo 1500 mAh 75C through two 20 A bucks set to 6 V"}, {"n": 12, "servo": "servos sold as 35 kg", "group": "strong", "runs": "a 6 V 20 A BEC, 30 minutes on 5000 mAh", "who": "Yertle", "url": "https://github.com/Jerome-Graves/yertle", "body": "spotmicro", "supply": "2S LiPo 5000 mAh 50C through a 20 A BEC set to 6 V"}],
    },
}
# end of power.json


def rnd(v, n=2):
    """The same rounding as in JavaScript."""
    return math.floor(v * 10 ** n + .5) / 10 ** n


def say(v, n=1):
    v = rnd(v, n)
    return str(int(v)) if v == int(v) else repr(v)


def amp(v):
    return say(v, 1 if v < 10 else 0)


def first(*values):
    return next((v for v in values if v is not None), None)


def volts_limit(servo):
    """The most volts a servo may get, and where that comes from: its own `volts_max`, power.json, or a guess from the volts of its numbers."""
    if servo.get("volts_max"):
        return dict(volts=servo["volts_max"], basis="sheet", url=None)
    known = POWER["servo_volts"].get(servo.get("name"))
    if isinstance(known, list) and servo.get("name") != "guess":
        return dict(volts=known[0], basis=known[1], url=POWER["sources"][known[2]]["url"])
    row = next((g for g in POWER["servo_volts"]["guess"] if servo["volts"] <= g[0] + 1e-9), None)
    return dict(volts=row[1] if row else servo["volts"], basis="estimate", url=None)


def strength_at(servo, v):
    """The share of its strength in the table that a servo has at these volts. Where somebody gives its strength at several volts (`at`): straight lines between these
    points, below the lowest in proportion to the volts. Otherwise in proportion below the volts of the table. Above the highest point half of what the volts promise, as
    measured servos gained, and never more than at the most volts it may get. The page: `strengthAt` in power.js."""
    r, most = v / servo["volts"], volts_limit(servo)["volts"]
    P = sorted([p["volts"], p["torque"]] if isinstance(p, dict) else p for p in servo.get("at") or [])      # servos.json has more in each point
    if len(P) < 2:
        return r if r <= 1 else 1 + .5 * (min(r, max(1, most / servo["volts"])) - 1)

    def torque(u):
        k = next((i for i, p in enumerate(P) if p[0] >= u), -1)
        (a, s), (b, t) = P[max(0, len(P) - 1 if k < 0 else k - 1)], P[max(0, k)]
        return s * (1 + .5 * (min(u, max(a, most)) / a - 1)) if k < 0 else s * u / a if k == 0 else s + (t - s) * (u - a) / (b - a)
    return torque(v) / torque(servo["volts"])


def wire_ohms(awg, meters):
    """There and back."""
    w = POWER["wires"]["awg"].get(str(awg))
    return 2 * meters * w[0] if w else None


WORDS = dict(a=1, an=1, one=1, single=1, two=2, dual=2, three=3, four=4, five=5, six=6, seven=7, eight=8, nine=9, ten=10, twelve=12, sixteen=16)
REG = r"(?:u-?bec|s-?bec|bec|step-?down|step-?up|buck-?boost|buck|boosters?|boost|lm2596s?|xl4015|xl4016|mp1584|regulators?|(?:dc-?dc )?converters?)"
LITHIUM = {3.6: 1, 3.7: 1, 4.2: 1, 7.2: 2, 7.4: 2, 8.4: 2, 10.8: 3, 11.1: 3, 12.6: 3, 14.4: 4, 14.8: 4, 16.8: 4, 18.5: 5, 22.2: 6}
BOARD = r"(?:arduino|uno|nano|mega|esp32|esp8266|5 ?v pin|bread ?board|dupont|jumper wires?)"
# "without a regulator", "do I need a buck?", "not through the Arduino": what is not there must not count as there. A 2S LiPo would look safe.
NOT_THERE = (rf"\b(?:no|not|without|w/o|never|dont|don't|doesn't|isn't|instead of|needs?|should i (?:use|add|buy|get)) (?:(?!lipo|life|nimh|nicd|li-ion|aaa?\b|cell|18650|powerbank)[a-z'-]+ |\d+(?:\.\d+)? ?[va] ){{0,4}}?"
             rf"(?:{REG}|{BOARD})s?\b(?: {REG}s?\b)?|\b(?:{REG}|{BOARD})s? (?:is |are |was )?(?:not|missing|later)\b"
             # "2S LiPo, 5 V BEC for the Arduino": the servos get nothing from that one
             rf"|(?:\b\d+(?:\.\d+)? ?[va] ){{0,2}}\b(?:{REG})s? (?:(?:is |only |just )*(?:for|to|powers|powering|feeds|feeding)) (?:only |just )?(?:the |my |an? )?"
             r"(?:arduino|uno|nano|mega|board|logic|esp32|raspberry|pi|controller|receiver)\b(?! 5 ?v| ?(?:and|\+|&) (?:the |my |all )?servos?)")
NUM = r"(?<!\d )(?<!\.)(\d+|" + "|".join(WORDS) + ")"
COUNT = r"(\d+|" + "|".join(list(WORDS)[2:]) + r")(?! ?[va]\b)"               # "20 a" is not one of something


def find(pattern, t):
    return re.search(pattern, t, re.A)


def number_in(t, pattern):
    m = find(pattern, t)
    return float(m[1]) if m else None


def num(w):
    return None if not w else WORDS[w] if w in WORDS else int(w)


def group(pattern, t):
    m = find(pattern, t)
    return num(m[1]) if m else None


def tidy(text):
    t = " " + ("" if text is None else str(text)).lower() + " "
    for a, b in ((r"[\u00a0\u2009\u202f]", " "), (r"[×✕*]", "x"), (r"[\u2018\u2019]", "'"), (r"[\u2013\u2014]", "-"), (r"(\d),(\d{3})(?=\s*mah)", r"\1\2"), (r"(\d),(\d)", r"\1.\2"),
                 (r"(\d)\s*(?:volts?|vdc|v dc)\b", r"\1 v"), (r"(\d)\s*(?:amps?|amperes?)\b", r"\1 a"), (r"(\d)\s*ma\b", r"\1 ma"), (r"(\d)([va])\b", r"\1 \2"),
                 (r"\b(\d+(?:\.\d+)?) ma\b", lambda m: digits(float(m[1]) / 1000) + " a"), (r"\b(\d+(?:\.\d+)?) ?ah\b", lambda m: say(float(m[1]) * 1000, 0) + " mah"),
                 (r"\bli-?po(?:ly)?s?\b|\blithium[- ]poly(?:mer)?\b", "lipo"), (r"\bli-?fe(?:po4?)?\b", "life"), (r"\b(?:li-?ion|lithium[- ]ion|liion)s?\b", "li-ion"),
                 (r"\bni-?mhs?\b|\beneloops?\b|\brechargeables?\b", "nimh"), (r"\bni-?ca?ds?\b", "nicd"), (r"\bdouble[- ]a\b", "aa"), (r"\btriple[- ]a\b", "aaa"),
                 (r"\b18650s\b", "18650"), (r"\bmignon\b", "aa"), (r"(\d)(aaa?)\b", r"\1 \2"), (r"(\d) a[- ]rated\b", r"\1 a"), (r"\bdc ?-? ?dc\b(?! ?(?:step|buck|boost|converter))", "converter"),
                 # "5.3 v-32 v to 1.2 v-32 v 12 a": what a converter could do, not what it is set to
                 (r"\b(\d+) (?:x )?1\.5 v (?=cells?\b|batter)", r"\1 aa "), (r"\b\d+(?:\.\d+)? v ?- ?\d+(?:\.\d+)? v\b", " "), (r"\bpower ?banks?\b", "powerbank"), (r"\bstep (down|up)\b", r"step-\1"), (r"\b(\d+)x(?=[a-z\d ])", r"\1 x "),
                 (r"(\d) ?s(\d) ?p\b", r"\1 s \2 p"), (r"\b(\d+) ?s\b", r"\1 s"), (r"\b(\d+)[- ]?cells?\b", r"\1 cell"), (r"\b(\d+(?:\.\d+)?) ?c\b", r"\1 c"), (r"\s+", " ")):
        t = re.sub(a, b, t, flags=re.A)
    return t


def digits(v):
    """A number as short as JavaScript writes it."""
    return str(int(v)) if v == int(v) else repr(v)


def board_in(t):
    if find(r"(?:through|via|from|off|over|on|by|into) (?:the |my |an? )?(?:arduino|uno|nano|mega|esp32|esp8266|5 ?v (?:pin|rail))|\b5 ?v pin\b|\b(?:arduino|uno|nano|mega)(?:'s)? 5 ?v\b", t):
        return "arduino"
    return "breadboard" if find(r"bread ?board|dupont|jumper wires?", t) else None


def read_between(t):
    """What stands between battery and servos, and the text without it."""
    B = POWER["between"]
    m = find(rf"(?:\b{COUNT} (?:x )?)?((?:\d+(?:\.\d+)? ?[va] ){{0,2}})(?:[a-z]+ ){{0,1}}?({REG})s?\b(?: (?:converters?|regulators?|modules?))?((?: ?(?:set|to|at|with|of|for|output|out|rated|up|max|stay|an?(?= \d)|,|\(|\)|-|=|\d+(?:\.\d+)? ?[va]\b))*)", t)
    if m:
        # its numbers stand right before the word ("12 a buck", "two 20 a bucks", "6 v 3 a bec") or after it ("buck 5 a", "bec set to 6 v")
        # "5 v 5 a bec, 7.4 v lipo": what comes after a comma belongs to the battery, if the regulator's own numbers stood before it
        whole, tail = m[0], m[4]
        if m[2] and "," in tail:
            whole, tail = whole[:len(whole) - len(tail) + tail.index(",")], tail[:tail.index(",")]
        word, near = m[3], f"{m[2]} {tail}"
        volts, before = [float(x) for x in re.findall(r"(\d+(?:\.\d+)?) ?v\b", near, re.A)], number_in(m[2], r"(\d+(?:\.\d+)?) ?v\b")
        own = [v for v in volts if not (v == before and v in LITHIUM and "bec" not in word)]       # "2s lipo 7.4 v buck 5 a": 7.4 V is the battery's
        chip = dict(lm2596=3, lm2596s=3, xl4015=5, xl4016=8, mp1584=3).get(word)
        kind = "bec" if "bec" in word else "boost" if re.search("boost|step-up", word) and "buck" not in word else "buck"
        rest = t.replace(whole, f" {digits(before)} v , " if len(own) < len(volts) else " , ", 1)
        return dict(kind=kind, volts=own[-1] if own else None, amps=first(number_in(near, r"(\d+(?:\.\d+)?) ?a\b"), chip), count=num(m[1]) or 1, **(dict(also=board_in(rest)) if board_in(rest) else {})), rest
    board = board_in(t)
    if board == "arduino":
        return (dict(kind="arduino", volts=B["arduino"]["volts"], amps=B["arduino"]["amps"], count=1),
                re.sub(r"\b(?:5 ?v (?:pin|rail)|(?:arduino|uno|nano|mega)(?:'s)? 5 ?v)\b", " ", t, flags=re.A))
    if board:
        return dict(kind="breadboard", volts=None, amps=B["breadboard"]["amps"], count=1), t
    return dict(kind="straight", volts=None, amps=None, count=1), t


def read_source(t):
    """One battery or supply out of one piece of text, or None."""
    unsure = []
    volts, amps, mah, label = (number_in(t, rf"(\d+(?:\.\d+)?) {p}\b") for p in ("?v", "?a", "?mah", "c"))
    in_groups = rf"\b(?:in|as) {NUM} (?:groups|packs|rows|strings)"
    groups = first(group(in_groups, t), group(rf"\b{NUM} (?:x )?(?:packs?|groups?|sets?|holders?) (?:of|with) ", t))
    side, row = "parallel" in t, bool(find(r"\bseries\b", t))
    rows = first(number_in(t, r"\b(\d+) (?:(?:are|is|cells?|batteries|of|them|each|connected|wired) )*in series\b"), number_in(t, r"\b(\d+) s \d+ p\b"))      # cells of one row, when several rows stand side by side

    # small round cells: "4 aa", "aa x 4", "8 nimh aa", "four aa alkaline"
    # lithium cells in the size of an AA have 3.7 V: four of them are 16.8 V, not 6
    if find(r"\b14500\b", t) or find(r"\baa\b", t) and (find(r"\bli-ion\b", t) and volts != 1.5 or volts in (3.6, 3.7)):
        cells = group(rf"\b{NUM}(?: x)? (?:x )?(?:(?!or |and |in )[a-z.\d-]+ ){{0,3}}?(?:14500|aa)\b", t)
        if not cells or cells > 6:
            return None
        unsure.append("Lithium cells in AA size have 3.7 V, not 1.5 V.")
        return pack("li-ion", "li-ion false", "14500", 1 if side and not row else cells, cells if side and not row else 1, mah, None, unsure)
    if find(r"\baaa?\b", t) and find(r"\blithium\b", t):
        return None                                                          # 1.5 V or 3.7 V? We do not know

    m = find(rf"\b{NUM}(?: x)? (?:x )?(?:1\.[25] v )?(?:(?!or |and |[va] )[a-z.\d-]+ ){{0,2}}?(aaa|aa)\b", t)
    after = None if m else find(r"\b(aaa|aa)(?: (?:batter(?:y|ies)|cells?|nimh|alkaline))* ?x ?(\d+)\b", t)
    if m or after:
        cells, size, parallel = (num(m[1]), m[2].upper(), 1) if m else (num(after[2]), after[1].upper(), 1)
        if not cells or cells > 24 or "nicd" in t and "nimh" not in t:
            return None
        kind = "nimh" if "nimh" in t else "alkaline"
        if kind == "alkaline" and "alkaline" not in t:
            unsure.append(f"We take {size} cells as alkaline, not rechargeable.")
        if (groups or 0) > 1 and find(in_groups, t):
            if cells % groups:
                return None
            cells, parallel = cells // groups, groups
        elif (groups or 0) > 1:
            parallel = groups
        elif rows and rows < cells and cells % rows == 0 and (side or find(r"\b\d+ s \d+ p\b", t)):
            cells, parallel = int(rows), int(cells // rows)
        if side and not row and parallel == 1:
            if cells < 6 or cells % 4:
                return None
            cells, parallel = 4, cells // 4
            unsure.append(f"We take it as {parallel} rows of 4 cells.")
        if cells > 6 and not row and not (volts and abs(volts / cells - 1.35) < .2):
            unsure.append(f"We take all {cells} cells in one row, {say(cells * (1.2 if kind == 'nimh' else 1.5))} V. Two rows side by side give half the volts.")
        return pack(kind, f"{kind} {size}", size, cells, parallel, mah, None, unsure)
    if find(r"\baaa?\b", t):
        return None                                                          # AA, but how many?

    if find(r"\b9 ?v (?:block|batter|cell|alkaline|pp3)|\bpp3\b|\b6lr61\b|\b9 v\b.*\bblocks?\b", t):
        n = group(rf"\b{NUM} (?:x )?9 v", t) or 1
        if n > 1 and row:
            return None                                                      # 18 V and more: not for servos, and nobody means it
        if n > 1 and not side:
            unsure.append(f"We take the {n} blocks side by side.")
        return pack("9v", "9v", "9 V", 1, n, None, None, unsure)

    # lithium: cells by "2s", "3 cell", "2 x 18650", "two li-ion", or by the usual volts
    life, poly, round_cell = (bool(find(p, t)) for p in (r"\blife\b", r"\blipo\b", r"\b(?:18650|21700|li-ion)\b"))
    nickel = "nimh" if find(r"\bnimh\b", t) else "nicd" if find(r"\bnicd\b", t) else None
    if nickel and not round_cell and not poly and not life:
        cells = first(number_in(t, r"\b(\d+) (?:s|cell)\b"), rnd(volts / 1.2, 0) if volts else None)
        of_one = (number_in(t, r"\b(\d+) (?:s|cell)\b") or 0) > 1 and volts and abs(volts - 1.2) < .06      # "8 cells of 1.2 v": the volts of one
        if not cells or cells > 12 or volts and not of_one and abs(volts / cells - 1.2) > .06:
            return None
        big = nickel == "nicd" or cells >= 6 or (mah or 0) > 2900 or bool(find(r"sub-?c|\brc (?:car|pack)", t))
        if not big:
            unsure.append("We take it as a pack of AA size cells.")
        return pack(nickel, f"{nickel} sub-C" if big else f"{nickel} AA", "pack" if big else "AA", int(cells), group(rf"\b{NUM} (?:x )?(?:packs|\d+(?:\.\d+)? v)", t) or 1, mah, None, unsure)
    both = find(r"\b(\d+) (?:in )?series\b.*?\b(\d+) (?:in )?parallel\b", t)                                  # "2 in series, 2 in parallel"
    s, p = first(number_in(t, r"\b(\d+) s\b"), both and both[1], number_in(t, r"\b(\d+) cell\b")), first(number_in(t, r"\b\d+ s (\d+) p\b"), both and both[2])
    s, p = s and int(s), p and int(p)
    if round_cell and not (poly and s):
        n = first(group(rf"\b{NUM} (?:x )?(?:3\.[67] v )?(?:(?!or |and |in |[va] )[a-z]+ ){{0,2}}?(?:18650|21700|li-ion)\b", t),
                  group(r"\b(?:18650|21700|li-ion)(?: (?:batter(?:y|ies)|cells?))?(?: \d+ ?mah)? ?x ?(\d+)\b", t))
        cells, parallel = first(s, n, LITHIUM.get(volts), 3 if volts == 12 else None), first(p, 1)
        if not cells or cells > 6:
            return None
        if not s and side and not row:
            cells, parallel = 1, cells
        elif not s and n == 2 and cells == 2 and not row and not volts:
            unsure.append("We take the two cells in a row, 7.4 V.")
        one = mah / p if p and mah else mah                                  # "2s2p 5000 mah" is the whole pack
        kind = ("li-ion false" if (one or 0) > POWER["cells"]["li-ion"]["true_mah"] and "21700" not in t and "18650" in t else
                "li-ion strong" if find(r"\b(?:25r|30q|vtc\d|hg2|he2|he4)\b|high[- ](?:drain|current)|\b(?:20|25|30|35) ?a\b", t) else "li-ion")
        if kind == "li-ion false":
            unsure.append(f"No 18650 holds {say(one, 0)} mAh. Cells with such labels were measured at about 500 mAh and give little current.")
        if kind == "li-ion":
            unsure.append("18650 cells differ a lot: good ones give 20 A, cheap ones 1.5 A.")
        return pack("li-ion", kind, "21700" if "21700" in t else "18650" if "18650" in t else None, cells, parallel, one, None, unsure)
    if life:
        cells = first(s, int(rnd(volts / 3.3, 0)) if volts else None)
        if not cells or cells > 6 or volts and abs(volts / cells - 3.25) > .1:
            return None
        return pack("life", "life", "pack", cells, first(p, 1), mah, label, unsure)
    named = first(LITHIUM.get(volts), 3 if poly and volts == 12 else None)
    if poly or s or named and not find(r"\b(?:supply|adapt[eo]r|charger|psu|bench|wall|converter)\b", t) and not amps:
        cells = first(s, named)
        if not cells or cells > 6 or s and named and named != s:
            return None
        if not poly:
            unsure.append("We take it as a LiPo.")
        twin = group(rf"\b{NUM} (?:x )?(?:\d+ (?:s|cell)\b|\d+(?:\.\d+)? v|lipo|packs?)", t) or 1
        if twin > 1 and not row and not side and cells == 1:
            unsure.append(f"We take the {twin} cells in a row, {say(3.7 * twin)} V.")
        if twin > 1 and (row or not side and cells == 1):                    # two 2S packs in a row are 4S
            return None if cells * twin > 6 else pack("lipo", "lipo", "pack", cells * twin, 1, mah, label, unsure)
        if twin > 1 and not side:
            unsure.append(f"We take the {twin} packs side by side.")
        return pack("lipo", "lipo", "pack", cells, first(p, twin), mah, label, unsure)

    # not a battery that we can see into
    if find(r"\blead\b|\bcar battery\b|\bsla\b|\bdrill\b|\bsolar\b", t):
        return None
    if find(r"\bpowerbank\b", t):
        return make_supply("powerbank", volts, amps, mah, unsure, bool(find(r"\bpd\b", t)))
    if find(r"\b(?:lab|bench|pc|atx|computer) (?:power )?(?:supply|psu)\b|\bbench\b|\batx\b", t):
        return make_supply("bench", volts, amps, None, unsure) if volts else None
    if find(r"\b(?:usb|phone) (?:wall )?(?:charger|adapt[eo]r|plug)\b|\bcharger\b", t):
        return make_supply("adapter" if volts and abs(volts - 5) > .3 else "charger", volts, amps, None, unsure)
    if find(r"\b(?:supply|adapt[eo]r|psu|wall ?wart|power brick|power source|wall power|mains|barrel)\b", t):
        return make_supply("adapter", volts, amps, None, unsure) if volts else None
    if find(r"\b(?:battery )?pack\b", t) and volts == 5 and amps:
        return make_supply("powerbank", volts, amps, mah, unsure)
    if find(r"\b(?:usb|laptop)\b", t):
        return make_supply("usb", volts, amps, None, unsure, bool(find(r"\bpd\b", t)))
    return None


def pack(kind, type_, size, cells, parallel, mah, label, unsure):
    """Everything about a pack of cells, for the good, the middle and the bad example."""
    c, small = POWER["cells"][type_], size in ("AA", "AAA")
    hold, per_cell = POWER["holders"]["9v" if type_ == "9v" else "AA" if small else "18650" if kind == "li-ion" else "pack"]["ohms"], small or kind == "li-ion"
    by_size = bool(c.get("per_ah"))
    if by_size and not mah:
        unsure.append(f"Size of the pack not given: counted as {c['mah']} mAh.")
    ah, known = (mah or c["mah"]) / 1000 if by_size else 1, not by_size or bool(mah)
    ohms = [((c["ohms"][i] / ah if known else c["ohms"][i] / (ah * [2.5, 1, .5][i])) * cells + hold[i] * (cells if per_cell else 1)) / parallel for i in range(3)]
    # a label can lie upwards, hardly downwards
    amps = [(min(label, c["amps"][i]) if label and by_size else c["amps"][i]) * (ah if known else ah * [.5, 1, 2.5][i]) * parallel for i in range(3)]
    if kind == "nimh" and size == "AA" and (mah or 0) > c["true_mah"]:
        unsure.append(f"Few AA cells hold {say(mah, 0)} mAh. One sold as 2700 gave 2200.")
    return dict(kind=kind, cells=cells, parallel=parallel, size=size, volts=[rnd(c["volts"][0] * cells), rnd(c["volts"][2] * cells)], volts_mid=rnd(c["volts"][1] * cells), ohms=rnd(ohms[1], 4),
                ohms_range=[rnd(ohms[0], 4), rnd(ohms[2], 4)], amps_max=rnd(amps[1]), amps_range=[rnd(amps[0]), rnd(amps[2])], mah=mah or None, basis=c["basis"], type=type_), unsure


def make_supply(kind, volts, amps, mah, unsure, pd=False):
    s = POWER["supplies"][kind]
    a, five = amps or s["amps"], kind in ("powerbank", "charger", "usb")
    # a power bank or USB-C plug that is set to 9 or 12 V gives them, and burns 6 V servos
    high = five and pd and (volts or 0) > 5.5
    if high:
        unsure.append(f"We take it that the servos get the {say(volts)} V of the {s['name']}.")
    elif five and volts and abs(volts - 5) > .5:
        unsure.append(f"A {s['name']} gives 5 V. We left out the {say(volts)} V.")
    v = s["volts"] if five and not high else volts
    if not v or v > 30:
        return None
    if not amps:
        unsure.append(f"Amps not given: counted as {digits(a)} A." if a else "Amps not given: read them on its label.")
    return dict(kind=kind, cells=None, parallel=1, size=None, volts=[v, v], volts_mid=v, ohms=s["ohms"][1], ohms_range=[s["ohms"][0], s["ohms"][2]], amps_max=rnd(a * s["true"][1]) if a else None,
                amps_range=[rnd(a * s["true"][0]), rnd(a * s["true"][2])] if a else None, mah=mah or None, basis=s["basis"], type=kind, label=a), unsure


def find_supply(text):
    """What somebody says about their battery -> {source, between, per, others, read, unsure}, or None when it does not say enough: that is no all-clear.
    "4 AA", "2S LiPo 2200 mAh 25C, 5 A buck", "two 18650", "9 V block", "power bank", "5 V 3 A adapter". read: what was understood; unsure: what had to be assumed."""
    t = re.sub(NOT_THERE, " ", tidy(text), flags=re.A)
    t = re.sub(r"\b(9|12|15|20) ?v (?:usb )?powerbank\b|\bpowerbank (?:with |at |on |set to )?(9|12|15|20) ?v\b", lambda m: f"powerbank pd {m[1] or m[2]} v", t, flags=re.A)
    t = re.sub(r"\s+", " ", t)
    per = group(rf"(?:per|for every|for each) {NUM} servos?\b", t)
    parts = re.split(r"\bor\b|[,;.]? \bthen\b|;|\bvs\b|/(?= ?[a-z])", re.sub(r"(?:per|for every|for each) \w+ servos?\b", " ", t, flags=re.A), flags=re.A)
    found, between, last, readable = [], None, None, False                    # readable: the last part said enough
    logic = r"\b(?:for|to|powers?|powering|feeds?) (?:the |my |an? )?(?:arduino|uno|nano|mega|board|logic|esp32|raspberry|pi)\b"
    for part in parts:
        b, rest = read_between(part)
        if b["kind"] != "straight":
            between = between or b
        # "9 v for the arduino, 4 aa for the servos": the first feeds the board, not the servos
        bits = [x for x in re.split(r",|\+| and (?=[a-z\d])", rest, flags=re.A) if not find(logic, x)]
        own = " ".join(bits) if any(read_source(f" {x} ") for x in bits) else rest.replace(",", " ")
        one = read_source(re.sub(r"\s+", " ", own))
        # "7.2 v nimh or lipo 2400 mah": volts and size are said once for both
        if not one and last and find(r"\b(?:lipo|nimh|nicd|life|li-ion)\b", own) and not find(r"\b\d+ s\b|\d ?v\b", own):
            one = read_source(re.sub(r"\s+", " ", f" {digits(last)} v {own}"))
        last = first(number_in(own, r"(\d+(?:\.\d+)?) ?v\b"), last)
        if not one and b["kind"] == "arduino":
            one = make_supply("usb", None, .5, None, ["We take it that the Arduino gets its power by USB."])
        readable = bool(one)
        if one:
            found.append((*one, b))
    if not found:
        return None
    shared = None if find(r"\bthen\b", t) else between                       # "4s or 6s, two bucks": the converter belongs to both; "4 aa, then ..." does not
    out = []
    for source, unsure, b in found:
        b = b if b["kind"] != "straight" else shared or b
        if b["kind"] in ("buck", "bec", "boost"):
            if not b["amps"]:
                unsure.append("Amps of the regulator not given: read them on it.")
            if not b["volts"]:
                unsure.append("Volts behind the regulator not given: counted as set right for the servo.")
        one = dict(source=source, between=dict(b), per=per or None, others=[], read="", unsure=unsure)
        one["read"] = supply_text(one)
        out.append(one)
    if find(r"\bthen\b", t):                    # "3 AA, then a PC supply": what comes last is what the robot has now
        if readable:
            out.reverse()
        else:
            out[0]["unsure"].append('We could not read what comes after "then", so this is the supply you had before.')
    return {**out[0], "others": out[1:]}


def supply_text(sup):
    s, b = sup["source"], sup["between"]
    n, side, kind = s["cells"], s["parallel"] > 1, s["kind"]
    many = "s" if n and n > 1 else ""
    if kind == "alkaline":
        name = f"{n} {s['size']} alkaline cell{many}"
    elif kind == "nimh":
        name = f"{n} {s['size']} NiMH cells" if s["size"] in ("AA", "AAA") else f"{say(n * 1.2)} V NiMH pack"
    elif kind in ("nicd", "9v", "lipo", "life"):
        name = {"nicd": f"{say(n * 1.2)} V NiCd pack", "9v": "9 V block", "lipo": f"{n}S LiPo", "life": f"{n}S LiFe"}[kind]
    elif kind == "li-ion":
        name = f"{n} {s['size'] or 'Li-ion'} cell{'s in a row' if n > 1 else ''}"
    else:
        name = POWER["supplies"][kind]["name"]
        if kind != "arduino" and not (kind == "usb" and s["volts"][1] == 5):
            name += f" {say(s['volts'][1], 0 if s['volts'][1] == 5.1 else 1)} V" + (f" {say(s['label'])} A" if s["label"] else "")
    size = f" {say(s['mah'], 0)} mAh" if s["mah"] else ""
    numbers = (f" {say(b['volts'])} V" if b["volts"] else "") + (f" {say(b['amps'])} A" if b["amps"] else "")
    way = ({"straight": "straight to the servos", "arduino": "through the Arduino", "breadboard": "through a breadboard or thin jumper wires"}.get(b["kind"])
           or f"through {str(b['count']) + ' x' if b['count'] > 1 else 'a'} {POWER['between'][b['kind']]['name']}{numbers}")
    way += " and " + {"arduino": "the Arduino", "breadboard": "a breadboard or thin jumper wires"}[b["also"]] if b.get("also") else ""
    if side and n == 1 and kind == "li-ion":
        return f"{s['parallel']} {s['size'] or 'Li-ion'} cells{size} side by side, {way}"
    return (f"{s['parallel']} x " if side else "") + name + size + (" side by side" if side else "") + f", {way}" + (f", one for every {sup['per']} servos" if sup["per"] else "")


MUCH = 1.2                                      # above the limit by this much is a danger; below it it is outside the data sheet: a warning
OFF = .5                                        # below this share of its strength a servo counts as off, because the chip inside stops: see with_supply


def meet(volts, ohms, want, g):
    """A source with fixed volts and a resistance into servos. want: amps; g: amps per volt of all servos when blocked."""
    if volts <= 0:
        return 0, 0
    v = volts - ohms * want
    if want <= g * v:
        return v, want                          # enough for what they ask
    low = volts / (1 + ohms * g)                # the servos push with all they have at these volts
    return low, g * low


def set_to(sup, servo):
    """Volts behind the regulator. Not said: as in the servo table, or a little less where the battery is too low for that."""
    v, s = min(servo["volts"], volts_limit(servo)["volts"]), sup["source"]
    return sup["between"]["volts"] or (v if sup["between"]["kind"] == "boost" or not s["cells"] else min(v, max(s["volts_mid"] - 1.6, .8 * v)))


def solve_supply(sup, servo, count, amps, which, moment, wires):
    """One example of the supply. which: 0 bad and nearly empty, 1 middle, 2 good and full."""
    s, b = sup["source"], sup["between"]
    kind, g = POWER["between"].get(b["kind"]), count * stall_amps(servo)[0] / servo["volts"]
    want = min(amps, g * servo["volts"])
    lead = wires and wire_ohms(wires["awg"], wires["meters"])
    wire = (lead + .01 if lead else POWER["wires"]["usual"]["ohms"][2 - which]) + (POWER["between"]["breadboard"]["ohms"][2 - which] if "breadboard" in (b["kind"], b.get("also")) else 0)
    open_, inner = [s["volts"][0], s["volts_mid"], s["volts"][1]][which], [s["ohms_range"][1], s["ohms"], s["ohms_range"][0]][which]
    own = POWER["supplies"].get(s["kind"])
    cap = math.inf if not own or not s["label"] else s["label"] * own["burst"] if moment else [s["amps_range"][0], s["amps_max"], s["amps_range"][1]][which]
    limit, stops = None, False
    if not kind or not kind.get("efficiency") and b["kind"] != "arduino":                 # straight, or only through wires
        volts, flow = meet(open_, inner + wire, want, g)
        out = flow
        if flow > cap:
            limit = "battery"
            if flow > 1.1 * cap:
                stops, flow, out, volts = True, cap, cap, min(volts, cap / g)
    else:
        put, drop = set_to(sup, servo), kind["drop"][2 - which]
        most = b["amps"] * b["count"] * (kind["burst"] if moment else kind["true"][which]) if b["amps"] else math.inf
        volts, flow = meet(put, wire, want, g)
        if flow > most:
            limit = "regulator"
            if flow > 1.1 * most:
                stops, flow, volts = True, most, min(volts, most / g)
        # the battery side: a converter turns watts into watts, the Arduino's own regulator only burns the rest
        usb, watts = b["kind"] == "arduino" and not s["cells"], (volts + wire * flow) * flow / (kind["efficiency"] or 1)
        root = open_ * open_ - 4 * inner * watts
        out = flow if b["kind"] == "arduino" else (open_ - math.sqrt(root)) / (2 * inner) if root > 0 else math.inf
        level = math.inf if usb else 0 if out == math.inf else open_ - inner * out
        if not usb and b["kind"] != "boost" and level < put + drop or out == math.inf:
            if b["kind"] == "boost":
                flow = open_ * open_ / (4 * inner) * kind["efficiency"] / put
                volts, out, limit, stops = min(volts, flow / g), open_ / (2 * inner), "battery", True
            else:                               # too few volts at the input: the output follows the battery down
                v, i = meet(open_ - drop, inner + wire, want, g)
                if v < volts:
                    if v < .95 * volts:
                        limit = "regulator" if open_ < put + drop else "battery"
                    volts, flow = v, min(flow, i)
                out = min(flow, open_ / (2 * inner))
        if out > cap:
            limit = "battery"
            if out > 1.1 * cap:
                stops, flow = True, flow * cap / out
                volts, out = min(volts, flow / g), cap
    volts = max(0, volts)
    strength = strength_at(servo, volts)
    if not limit and strength < .9:
        limit = "wires" if wire * flow > .1 * servo["volts"] and wire > inner else "battery" if inner * out > .06 * open_ else None
    return dict(volts=volts, strength=strength, amps=flow, out=out, limit=limit, stops=stops, open=open_)


def lasts(s, out, which):
    """Minutes at this many amps out of the battery."""
    c = POWER["cells"].get(s["type"])
    if not c and not (s["kind"] == "powerbank" and s["mah"]) or not out > 0:
        return None
    if not c:
        return s["mah"] * POWER["supplies"]["powerbank"]["yield"] * [.7, 1, 1.1][which] / 1000 / out * 60
    i, spread = out / s["parallel"], [.6, 1, 1.25][which]
    if c.get("ah"):                             # measured: how much is left of the cell at this current
        t = c["ah"]
        above = next((k for k, row in enumerate(t) if row[0] >= i), None)
        k = max(0, min(len(t) - 2, len(t) - 2 if above is None else above - 1))
        a, b = t[k], t[k + 1]
        return min(3, a[1] * (i / a[0]) ** (math.log(b[1] / a[1]) / math.log(b[0] / a[0]))) / i * 60 * spread
    mah = c["mah"] if s["type"] == "li-ion false" else min(s["mah"] or c["mah"], math.inf if c.get("per_ah") else c["true_mah"])
    return .8 * mah / 1000 / i * 60 * (spread if s["mah"] else [.4, 1, 2][which])


def under_load(sup, servo, count, amps, moment=False, wires=None):
    """Volts at the servos when all of them together ask for so many amps, and what share of their strength is left. A motor's current follows its torque, so we
    look for the point where volts and amps fit together. range: a bad and a good example of the same supply; print that, one number is too exact.
    shuts_down: more is asked than it can give. Then nobody knows the volts. moment: for a tenth of a second. wires: dict(awg, meters), one way."""
    s, groups = sup["source"], max(1, count / sup["per"]) if sup["per"] else 1            # every group has its own supply
    bad, mid, good = (solve_supply(sup, servo, count / groups, amps / groups, k, moment, wires) for k in range(3))
    vmax, straight = volts_limit(servo)["volts"], sup["between"]["kind"] in ("straight", "breadboard")
    high = good["volts"] if straight else sup["between"]["volts"] or 0
    over, much = high > 1.03 * vmax, high > MUCH * vmax
    time = [None if mid["stops"] else lasts(s, x["out"], k) for k, x in enumerate((bad, mid, good))]
    short = lambda m: None if m is None else rnd(m, 1) if m < 10 else rnd(m, 0)
    limit, says = "over-voltage" if much else mid["limit"] or ("over-voltage" if over else None), []
    most = bool(s["amps_max"] and mid["out"] > s["amps_max"] * 1.05 and s["cells"])
    if over:
        says.append(f"Up to {say(high)} V reach the servo. {'It is made for' if much else 'Its limit is'} {say(vmax)} V at most.")
    if mid["stops"]:
        says.append(f"They ask for {amp(min(amps, count * stall_amps(servo)[0]))} A. The {'regulator' if limit == 'regulator' else 'supply'} gives about {amp(mid['amps'] * groups)} A, "
                    "then it limits or switches off and the servos reset.")
    elif limit == "regulator":
        says.append("The battery has too few volts for this regulator: it needs about 1.5 V more than it gives." if mid["volts"] < .97 * set_to(sup, servo) else "The regulator works at its limit and gets hot.")
    elif limit == "battery":
        says.append(f"Under this load the battery falls from {say(mid['open'])} to {say(max(0, mid['open'] - s['ohms'] * mid['out']))} V.")
    elif limit == "wires":
        says.append(f"The wires and contacts eat {say(mid['open'] - mid['volts'])} V.")
    if most and not moment:
        says.append(f"{amp(mid['out'] * groups)} A is more than this battery gives for long.")
    if not mid["stops"]:
        says.append(f"About {say(mid['volts'])} V at the servos, {say(100 * mid['strength'], 0)}% of the strength in our table.")
    pair = lambda k: [rnd(min(bad[k], mid[k])), rnd(max(good[k], mid[k]))]
    return dict(volts_at_servo=rnd(mid["volts"]), strength=rnd(mid["strength"]), amps=rnd(mid["amps"] * groups), battery_amps=rnd(mid["out"] * groups),
                limit=limit or ("battery" if most and not moment else None), shuts_down=mid["stops"], minutes=short(time[1]),
                range=dict(volts=pair("volts"), strength=pair("strength"), minutes=None if time[0] is None else [short(min(time)), short(max(time))]), says=says)


FUSES = 3, 5, 7.5, 10, 15, 20, 25, 30, 40        # blade fuses that every car shop has


def real_robots(servo, count):
    """At most two robots that people built with servos like these, the nearest in number, and what they run on: from power.json. None for bus servos."""
    group = None if servo.get("bus") else "micro" if servo.get("class") in ("9g", "mini") or servo["mass"] < .03 else "standard" if servo["torque"] < 1.3 else "strong"
    near = [r for r in POWER["real"]["robots"] if r["group"] == group and r["n"] <= 2 * count and count <= 2 * r["n"]]
    return sorted(near, key=lambda r: (abs(r["n"] - count), r["servo"] != servo.get("name")))[:2]


def power_check(sup, servo, count, quick=None):
    """Does this supply feed so many servos? quick: from quick_power. verdict: ok, tight, no, danger. fix: what helps, best first; battery safety is always among
    the first two."""
    stall, share = count * stall_amps(servo)[0], POWER["shares"]
    q = quick or dict(stand=share["stand"] * stall, walk=[x * stall for x in share["walk"]], peak=[x * stall for x in share["peak"]])
    high_peak = (q.get("peak") or q["walk"])[1]
    stand, walk = under_load(sup, servo, count, q["stand"]), under_load(sup, servo, count, q["walk"][1])
    start_up, all_stalled, peak = under_load(sup, servo, count, share["start"] * stall, True), under_load(sup, servo, count, math.inf), under_load(sup, servo, count, high_peak, True)
    # Nobody knows the amps of a robot well, so there are two ends. no: too weak even at the lower one. ok: enough at the upper one too. tight: between them
    low = dict(stand=(q.get("stand_range") or [q["stand"]])[0], walk=q["walk"][0], peak=(q.get("peak") or q["walk"])[0])
    least = {k: under_load(sup, servo, count, a, k == "peak") for k, a in low.items()}
    s, b, limit, dangers, fix = sup["source"], sup["between"], volts_limit(servo), [], []
    lithium, regulated, straight = s["kind"] in ("lipo", "li-ion", "life"), b["kind"] in ("buck", "bec", "boost"), b["kind"] in ("straight", "breadboard")
    high, name, sure = s["volts"][1] if straight else b["volts"] or 0, servo.get("name") or "this servo", " (our estimate)" if limit["basis"] == "estimate" else ""
    full, vmax = stand["range"]["volts"][1], limit["volts"]
    # before the robot stands almost nothing flows (5 to 10 mA per servo), and the servos get all volts, from a 9 V block too
    over = high > MUCH * vmax
    a_bit = not over and full > 1.03 * vmax
    if over:
        dangers.append(f"Too many volts: {say(high)} V {'when full' if straight and s['cells'] else 'from the supply' if straight else 'from the regulator'}, and {name} may get {say(vmax)} V at most{sure}. It can burn. Do not connect it like this.")
    in_bread = "breadboard" in (b["kind"], b.get("also"))
    if "arduino" in (b["kind"], b.get("also"), s["kind"]):
        dangers.append(f"Servo current through the Arduino: it gives about {say(POWER['between']['arduino']['amps'])} A, the servos ask for {amp(q['walk'][1])} A and more. "
                       "It resets, and its regulator or the USB port can break.")
    board = POWER["between"]["breadboard"]["amps"]
    if in_bread and q["walk"][1] > board:
        dangers.append(f"A breadboard is good for about {say(board)} A. {amp(q['walk'][1])} A heats its contacts and can melt it.")
    groups = max(1, count / sup["per"]) if sup["per"] else 1
    bears = (1 if s["type"] == "li-ion false" else 1.2) * s["amps_max"] * groups if lithium and s["amps_max"] else math.inf
    warm = walk["battery_amps"] > bears >= least["walk"]["battery_amps"]
    if least["walk"]["battery_amps"] > bears:
        dangers.append(f"Walking pulls {amp(least['walk']['battery_amps'])} A or more out of a battery that is good for about {amp(s['amps_max'] * groups)} A. It gets hot and can swell or burn.")

    down, weak = stand["shuts_down"] or walk["shuts_down"] or peak["shuts_down"], walk["strength"] < .7 or stand["strength"] < .7
    gone = any(x["shuts_down"] for x in least.values())
    fails = gone or least["walk"]["strength"] < .5 or least["stand"]["strength"] < .5           # half: below it a servo counts as off, see with_supply
    unlabeled = not s["cells"] and not s["label"]
    blind = b["amps"] is None and regulated or unlabeled
    at_once = start_up["shuts_down"] or start_up["strength"] < .5
    close = (walk["strength"] < .85 or walk["range"]["strength"][0] < .5 or at_once or a_bit or blind or walk["minutes"] is not None and walk["minutes"] < 5 or walk["limit"] == "battery")
    verdict = "danger" if dangers else "no" if fails else "tight" if down or weak or close else "ok"

    # what helps, best first
    target = min(b["volts"], vmax) if not straight and b["volts"] and not over else min(vmax, servo["volts"] if servo["volts"] >= 6 else 6 if vmax > 6 else 5)
    need, new_pack = max(3, math.ceil(min(max(high_peak, q["walk"][1] / POWER["between"]["bec"]["true"][0], .55 * stall), stall) - 1e-9)), False
    cells = 4 if target > 9 else 3 if target > 6.05 or need > 14 else 2
    reg = f"a BEC or converter that gives {say(target)} V and {need} A for long{' (or two, each for half of the servos, their plus wires not joined)' if need > 10 else ''}"
    meter = " Measure its volts before you connect a servo: new ones can be set to anything."
    lipo = f"a {cells}S LiPo of about {max(1000, math.ceil(need * 1.2 * target / (3.6 * cells) / 10 / .5) * 500)} mAh and {reg}"
    if over and s["kind"] == "9v":
        new_pack = True
        fix.append(f"Do not use a 9 V block for servos: too many volts at rest, far too few amps when they move. Use {lipo}.{meter}")
    elif over and s["amps_max"] and not s["cells"] and s["volts"][1] * s["amps_max"] * .85 < target * high_peak:
        fix.append(f"Use a supply that gives {say(target)} V and {need} A itself.")
    elif over:
        fix.append(f"Put {reg} between {'battery' if s['cells'] else 'supply'} and servos.{meter}")
    if any("Arduino" in d for d in dangers):
        fix.append("Give the servos their own supply. The Arduino shares only ground and signal with them.")
    if in_bread:
        fix.append("Solder thick wires (18 AWG or thicker) or use screw terminals for the servo power. Only signals may go through the breadboard.")
    if not over and (down or weak or walk["limit"] == "battery" or s["kind"] in ("alkaline", "9v")):
        if walk["limit"] == "regulator" and s["cells"] and s["volts_mid"] < (b["volts"] or servo["volts"]) + 1.6 and not walk["shuts_down"]:
            fix.append("Use a battery with one more cell in a row, or a regulator that works with less difference between input and output.")
        elif regulated and "regulator" in (walk["limit"], peak["limit"]):
            fix.append(f"Use {reg}. Count on 40 to 70% of the amps printed on cheap boards.{meter}")
        elif not (s["kind"] == "lipo" and s["cells"] >= cells) or walk["limit"] == "battery":
            new_pack = True
            fix.append(f"Use {lipo}.{meter}")
    if verdict == "tight" and regulated and b["kind"] != "boost" and s["cells"] and s["volts"][0] < (b["volts"] or max(set_to(sup, servo), min(6, vmax))) + 1.5:
        fix.append("One more cell in a row helps: a regulator wants 1.5 to 2 V more at its input than it gives, also when the battery is nearly empty.")
    if s["kind"] == "alkaline" and not over:
        fix.append(f"Quick help: NiMH cells in the same holder. They hold their volts far better, but start at {say(1.4 * s['cells'])} V, not {say(1.6 * s['cells'])}.")
    if blind:
        fix.append(f"Find out how many amps your {'supply' if unlabeled else 'regulator'} gives. You need about {need} A.{meter if regulated and not b['volts'] else ''}")
    if verdict != "ok" and not over and start_up["limit"] and at_once:
        fix.append("Start the servos one after another, 0.1 to 0.2 s apart, and feed the Arduino from its own supply, with ground joined, so that it does not reset.")
    if a_bit:
        fix.append(f"Up to {say(full)} V when full is over the {say(vmax)} V limit of {name}{sure}. It can run hot and fail early. A regulator avoids it.")
    # the page shows two or three lines, and the battery is what can start a fire: always among them, also when it is us who say "use a LiPo"
    if lithium or new_pack or s["type"].endswith(" sub-C"):
        through = not straight or over or new_pack
        amps = high_peak / groups * (target / ((3.75 * cells if new_pack else s["volts_mid"]) * .85) if through else 1)
        fuse, type_ = next((f for f in FUSES if f >= 1.5 * amps), None), "lipo" if new_pack else s["kind"]
        wire = next((g for g in (22, 20, 18, 16, 14, 12) if POWER["wires"]["awg"][str(g)][1] >= max(fuse or math.inf, 1.25 * high_peak / groups)), None)
        kind = {"lipo": "LiPo", "li-ion": "Li-ion", "life": "LiFe"}.get(type_)
        care = ("A LiPo needs care: " if new_pack else "Battery safety: ") + (f"a fuse of about {say(fuse)} A close to its plus side, power wires of {wire} AWG or thicker" if wire
                                                                             else "split the servos into groups, each with its own fuse and thick wires")
        care += f", stop at {'2.8' if type_ == 'life' else '3.3'} V per cell. Charge it only with a {kind} charger, and stay with it." if kind else ". A short circuit can melt its wires."
        fix.insert(1, care + (" Join packs or cells side by side only when they are the same type and equally full." if s["parallel"] > 1 and not new_pack else ""))

    share_, at, who = say(100 * walk["strength"], 0), f"about {say(walk['volts_at_servo'])} V at the servos", "regulator" if "regulator" in (walk["limit"], peak["limit"]) else "supply"
    if over or dangers and b["kind"] != "straight":
        why = dangers[0] + (" It is also too weak when the robot walks." if over and (down or weak) else "")
    elif least["stand"]["shuts_down"]:
        why = f"The {who} gives up when the robot only stands: the servos ask for {amp(low['stand'])} A or more."
    elif gone:
        why = f"The {who} gives up when the robot walks: the servos ask for {amp(low['walk'] if least['walk']['shuts_down'] else low['peak'])} A or more."
    elif verdict == "tight" and down:
        why = f"Perhaps enough: walking takes {amp(q['walk'][0])} to {amp(q['walk'][1])} A, and this {who} gives about {amp((stand if stand['shuts_down'] else walk if walk['shuts_down'] else peak)['amps'])} A."
    elif dangers:
        why = dangers[0]
    elif weak and not walk["limit"]:
        why = f"Too few volts for {name}: it needs {say(servo['volts'])} V for the strength in our table, and walking leaves {at}, {share_}%."
    elif weak and verdict == "tight":
        why = f"Perhaps enough: walking takes {amp(q['walk'][0])} to {amp(q['walk'][1])} A, and at the upper end {at.replace('at the', 'reach the', 1)}."
    elif weak:
        why = f"This supply is too weak: walking leaves {at}, {share_}% of their strength."
    elif verdict == "ok":
        why = f"Enough: {at} while it walks."
    elif blind and walk["strength"] >= .85:
        why = f"Enough if the {'supply' if unlabeled else 'regulator'} gives {need} A. We do not know that."
    elif walk["strength"] < .85:
        why = f"It is tight: walking leaves {at}, {share_}% of their strength."
    elif at_once:
        why = f"Enough to walk, with {at}, but not when all servos start at once."
    elif a_bit:
        why = f"Enough, with {at}, but {say(full)} V when full is more than {name} should get."
    elif walk["minutes"] is not None and walk["minutes"] < 5:
        why = f"Enough, with {at}, but only for about {say(walk['minutes'], 0)} minutes."
    elif s["cells"]:
        why = f"It works with a good and full battery, with {at}. A weak or empty one is not enough."
    else:
        why = f"Just enough, with {at}, if the supply gives what its label says. Many do not."
    if warm and verdict == "tight":            # no danger, because at the lower end the battery bears it; but fire is worth a sentence
        why += f" Walking may pull {amp(walk['battery_amps'])} A out of a battery that is good for about {amp(s['amps_max'] * groups)} A: feel it after a minute, and stop if it gets warm."
    return dict(least, most=dict(stand=stand, walk=walk, peak=peak), start_up=start_up, all_stalled=all_stalled, verdict=verdict, why=why, dangers=dangers, fix=fix, unsure=sup.get("unsure") or [])


# ------------------------------------------------------------------ fault finder: it is built, and it misbehaves

# diagnose and next_question say the same as web/diagnose.js in the browser: when you change one, change the other. Its first lines explain limits, power and facts.
# Possible causes, never a verdict.
SYMPTOMS = {
    "sinks": dict(label="sinks or cannot get up", before=None),
    "shakes": dict(label="shakes or twitches", before=None),
    "resets": dict(label="resets or loses the servos", before=None),
    "hot": dict(label="gets hot, smokes or burns", before="Unplug the battery now. Do not use a servo, wire or battery again that smoked, melted or is swollen. Never charge or press a swollen battery. "
                "Put it outside, away from anything that burns, and take it to battery recycling."),
    "falls": dict(label="walks badly or falls", before=None),
    "one_leg": dict(label="one leg is weaker or wrong", before=None),
}
# Solved cases per symptom (of), and how often each cause was found. A 0 is usual advice that nobody confirmed. The order counts where two causes weigh the same
CONFIRMED = {
    "sinks": dict(of=9, overload=2, wires=2, supply=1, regulator=1, horn=1, servo=1, brain=1),
    "shakes": dict(of=9, supply=2, play=2, signal=2, regulator=1, code=1, brain=1, wires=0, overload=0),
    "resets": dict(of=13, brain=5, supply=3, regulator=1, board=1, arduino=1, servo=1, cable=1, wires=0),
    "hot": dict(of=3, servo=2, polarity=1, overload=0),
    "falls": dict(of=2, overload=1, gait=1, supply=0, regulator=0, wires=0, horn=0),
    "one_leg": dict(of=6, horn=2, type=2, servo=1, code=1),
}
METER = ("Set the multimeter to DC volts, red lead in the V socket, never in the A socket. Push the tips into the back of one servo plug: black on minus, red on plus. "
         "They must not touch each other.")
BOX = "Put a box just under the body to catch it, and stop if anything gets hot."
WAIT = "Only after the danger above is fixed: "
FED_BY = dict(supply="the battery or adapter", regulator="the regulator", wires="the wires")


def number(v):
    """v if it is a number that can be used, else None."""
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


def percent(v):
    return f"{say(100 * v, 0)}%"


def weight_text(m):
    return f"{max(1, math.floor(100 * m + .5))}0 g" if m < .995 else f"{say(m, 2)} kg"


def fault_look(symptom, limits=None, power=None, facts=None):
    """All that the causes look at, worked out once."""
    f, P = facts or {}, power
    s, sup = f.get("servo") or {}, f.get("supply") or {}
    b, source = sup.get("between") or {}, sup.get("source") or {}
    kind, regulated = b.get("kind"), b.get("kind") in ("buck", "bec", "boost")
    # measured beats computed: a sag of a fifth is a fault, a tenth is a hint
    rest, stand, battery, table = (number(v) for v in (f.get("volts_rest"), f.get("volts_standing"), f.get("volts_battery"), s.get("volts")))
    full = first(rest, table)
    sag = 1 - stand / full if stand is not None and full else None
    try:
        most = volts_limit(s)["volts"]
    except (KeyError, TypeError):
        most = None                              # nobody can say
    seen = max(rest or 0, stand or 0)
    high = dict(volts=seen, max=most, burns=seen > MUCH * most) if most and seen > 1.03 * most else None
    at = P and (P["stand"] if symptom in ("sinks", "hot") else P["start_up"] if symptom == "resets" else P["walk"])
    blind = not b.get("amps") if regulated else bool(source and not source["cells"] and not source.get("label"))       # our estimate then only hopes that the amps are there
    gap = battery - stand if stand is not None and battery is not None else None
    low = stand is not None and table is not None and stand < .8 * table                    # steady, but too few for this servo
    lost_on_the_way = gap is not None and gap >= .4 and not regulated
    volts = 0                                    # how strongly the numbers say that too little arrives at the servos
    if sag is not None:
        volts = 3 if sag >= .2 else 1.5 if sag >= .1 or lost_on_the_way else 1 if low else -2
    elif at:                                     # "tight" because of too many volts is no sign of too few
        volts = (2.5 if P["stand"]["shuts_down"] else 2 if at["shuts_down"] or at["strength"] < .7 else 1 if at["strength"] < .85 else
                 -1 if P["verdict"] == "ok" or not blind and at["strength"] >= .95 and at["range"]["strength"][0] >= .75 else .5)
    # where they get lost: battery steady and plug low means behind the battery
    where = None
    if sag is not None and volts >= 1.5 and gap is not None:
        if regulated:                            # the battery is fine, what comes after it is not
            where = "supply" if battery < .85 * source["volts"][0] else "regulator"
        else:
            where = "supply" if gap < .4 else "wires" if sup else None
    elif volts == 1 and low:
        where = "supply"
    elif sag is None and volts > 0:
        where = dict(battery="supply", regulator="regulator", wires="wires").get(at["limit"])
    # a step-down regulator needs about 2 V more than it gives; two lithium cells for 6 V are too few when they are nearly empty
    thin = bool(regulated and kind != "boost" and source["cells"] and source["volts"][0] < (b.get("volts") or max(6, table or 0)) + 1.5)
    return types.SimpleNamespace(
        symptom=symptom, f=f, L=limits, P=P, at=at, high=high, thin=thin, blind=blind and sag is None, b=b, source=source, rest=rest, stand=stand, battery=battery, table=table, full=full, sag=sag,
        gap=gap, low=low, lost_on_the_way=lost_on_the_way, volts=volts, where=where, fed=sag is not None and volts < 0, name=s.get("name") or "the servos", regulated=regulated, known=bool(sup),
        arduino="arduino" in (kind, source.get("kind"), b.get("also")), bread="breadboard" in (kind, b.get("also")))


def lost(c, place):
    """Evidence for one of the three places where volts get lost."""
    return c.volts if c.volts <= 0 else c.volts - (0 if place == "supply" else .5) if c.where is None else c.volts - 2 * (c.where != place)


def lost_text(c, place):
    if c.blind and place == ("regulator" if c.regulated else "supply") and not (c.at and c.at["shuts_down"]):
        when = "when they all start" if c.symptom == "resets" else "only to stand" if c.symptom in ("sinks", "hot") else "when it walks"
        return f"You did not say how many amps {FED_BY[place].replace(' or adapter', '')} gives." + (f" The servos ask for about {say(c.at['amps'])} A {when}." if c.at else "")
    return f"The numbers point to {FED_BY[c.where]} instead." if c.volts > 0 and c.where and c.where != place else volts_seen(c)


def repair(P):
    """What power_check would change first. When that is a LiPo, its fuse and charger must stand right beside it."""
    fix = P["fix"] if P else []
    care = next((x for x in fix if x.startswith("A LiPo needs care")), None)
    return None if not fix else f"{fix[0]} {care}" if care and "LiPo of about" in fix[0] else fix[0]


def volts_seen(c):
    """What was measured at the servos, else what we computed."""
    if c.stand is not None:
        load, sag = f"You measured {say(c.stand)} V at the servos under load", c.sag or 0
        if sag < .1 and c.lost_on_the_way:
            return f"You measured {say(c.battery)} V at the battery and {say(c.stand)} V at the servos at the same moment. The rest gets lost on the way."
        if sag < .1 and c.low:
            return f"{load}. It hardly falls, but the strength in our table needs {say(c.table)} V."
        if sag >= .1:
            return load + (f" and {say(c.rest)} V without" if c.rest is not None else f"; {c.name} should get about {say(c.full)} V") + ". That is too much loss."
        return f"{load}. That is not too little but too much: {c.name} may get {say(c.high['max'])} V." if c.high else f"{load}, so they do get their volts."
    if not c.at:
        return ""
    when = "when it stands" if c.symptom in ("sinks", "hot") else "when all servos start at once" if c.symptom == "resets" else "when it walks"
    if c.at["shuts_down"]:
        return f"Our estimate: {when}, the servos ask for more amps than this supply gives."
    return f"Our estimate: {when}, about {say(c.at['volts_at_servo'])} V reach the servos, {percent(min(1, c.at['strength']))} of the strength in our table."


def load_seen(c):
    """What `limits` says about the weight, and whose numbers those are."""
    L, f = c.L or {}, c.f
    if not L.get("level"):
        return ""
    ours = [what for k, what in (("weight_known", "weight"), ("leg_known", "leg length")) if f.get(k) is not True]
    guess = " Weight and leg length are our guess, not yours." if len(ours) == 2 else f" The {ours[0]} is our guess, not yours." if ours else ""
    holds, load, mass, leg = (number(v) for v in ((L.get("max_kg") or {}).get("holds"), L.get("load"), L.get("mass"), L.get("leg")))
    size = f"At {weight_text(mass)} and {say(100 * leg, 0)} cm legs" if mass is not None and leg is not None else "At this size"
    if L["level"] == "sinks":
        return f"{size} it is too heavy for {c.name}" + (f": they hold about {weight_text(holds)}" if holds else "") + f".{guess}"
    part = f" The hardest working servo uses {percent(min(1, load))} of its strength only to stand; for a long time about a third is fine." if load and load > 0 else ""
    return f"{size} {c.name} can hold it{', but hardly while walking' if L['level'] == 'doubtful' else ''}.{part}{guess}"


def together(*parts):
    return " ".join(p for p in parts if p)


# every cause: e: what this robot's numbers say, from -2 (against) over 0 (nothing known) to 3 (clearly for), None: impossible for this robot. why, test, fix: texts.
# off: its test is done with the battery unplugged, so it is safe at any time
def overload_e(c):
    level, load = (c.L or {}).get("level"), number((c.L or {}).get("load"))
    e = 0 if not c.L else 2.5 if level == "sinks" else 1 if level == "doubtful" or load is not None and load > .36 else -1
    if c.L and c.f.get("weight_known") is not True:
        e -= math.copysign(.5, e)                # our own guess of the weight proves less
    return e + {True: .5, False: -1.5}.get(c.f.get("lifted_ok"), 0) + c.fed


def overload_fix(c):
    L = c.L or {}
    holds, mass = number((L.get("max_kg") or {}).get("holds")), number(L.get("mass"))
    if L.get("level") == "sinks" and holds is None:
        return "Shorter legs or stronger servos. At this leg length even the bare robot is too heavy for these servos."
    over = holds is not None and mass is not None and mass > holds
    return (f"Take off {weight_text(mass - holds)} or more, or" if over else "First") + (" bring the feet closer to the body or make the legs shorter: half the distance needs half the strength. Only then buy stronger "
                                                                                         "servos, and check that the supply can feed them.")


def told(c, fact, yes="", no=""):
    """One text or number for yes, one for no, nothing if nobody said."""
    v = c.f.get(fact)
    return yes if v is True else no if v is False else type(yes)()


STAYED, MOVED, IN_AIR = "The fault stayed at the leg when you swapped the servo.", "The fault moved along with the servo.", "It is wrong in the air too, so weight is not the reason."
CAUSES = {
    "overload": dict(
        name="Too much weight or too long a lever for the servos", e=overload_e, fix=overload_fix,
        why=lambda c: together(load_seen(c), told(c, "lifted_ok", "It moves well in the air, so it is the weight that stops it.", IN_AIR), volts_seen(c) if c.fed else ""),
        test=lambda c: dict(
            hot="Use only servos that never smoked. Rest the body on a box so that the feet hang free, let it move for 5 minutes and stay with it. Switch off and touch the servos briefly. "
                "Cool in the air but hot on the ground: it is the load.",
            falls="Let it stand still on all legs for one minute, then lift one foot by hand. If the others give way, they are too weak to walk.",
            shakes="Lift the robot off the ground. If the shaking stops in the air and comes back on the ground, the load is too much.",
        ).get(c.symptom, "Move the feet closer to the body, straight under the lifting servos, and try again. If it now stands, the lever was too long. It costs nothing.")),
    "supply": dict(
        name="The battery or adapter cannot give enough amps", e=lambda c: lost(c, "supply"), why=lambda c: lost_text(c, "supply"),
        test=lambda c: f"{METER} Read it with the legs in the air, then while the robot stands. {BOX} If it falls by more than a fifth, measure at the battery too. The battery falls as well: it is too weak or "
                       "empty. No meter: try new cells, or rechargeable ones fully charged in their own charger. Never charge alkaline cells.",
        fix=lambda c: c.volts > 0 and repair(c.P) or "A battery made for high current (a NiMH pack, or a LiPo with a fuse), with volts that fit the servos and its own charger. Alkaline AA cells and 9 V blocks are "
                                                     "too weak for most walking robots."),
    "regulator": dict(
        name="The regulator is too small, or gets too few volts",
        e=lambda c: None if c.known and not c.regulated else max(1.5 if c.thin and c.sag is None else .5 if c.blind else -2, lost(c, "regulator")),
        why=lambda c: (f"Your battery falls to about {say(c.source['volts'][0])} V before it is empty. A regulator needs about 2 V more than it gives, and fails first when the robot pushes. " if c.thin and c.sag is None else "")
        + ("" if c.thin and c.where == "supply" else lost_text(c, "regulator")) or (f"Yours is sold as {say(c.b['amps'])} A. Cheap ones give less for long." if c.regulated and c.b.get("amps") else ""),
        test=lambda c: f"{METER} Read the input and the output of the regulator while the robot stands. {BOX} Input steady but output falls: the regulator is the weak part.",
        fix=lambda c: "regulator" in (c.at and c.at["limit"], c.where) and repair(c.P) or "A regulator for more amps, or one for each half of the legs with the outputs not joined. Its input needs about 2 V more "
                                                                                          "than its output, so perhaps one more cell in a row. Measure its output before you connect a servo."),
    "wires": dict(
        name="Volts get lost in thin wires, plugs or a breadboard", e=lambda c: max(1.5, lost(c, "wires")) if c.bread else lost(c, "wires"),
        why=lambda c: together("Your servo current runs through a breadboard.", volts_seen(c)) if c.bread else lost_text(c, "wires"),
        test=lambda c: f"{METER} Read it while the robot stands, then read the battery at the same moment. {BOX} More than half a volt between the two is lost on the way.",
        fix=lambda c: "Take the servo power off the breadboard. Run short, thick wires (18 AWG or thicker) from the supply to the servo board, soldered or in screw terminals."),
    "brain": dict(                               # low volts at the servos are low volts for a controller that shares them
        name="The controller loses its own power for a moment",
        e=lambda c: 3 if c.f.get("brain_ok") is True else -2 if c.f.get("brain_ok") is False else c.volts - 1.5 * (c.symptom != "resets") if c.volts > 0 else 0,
        why=lambda c: "With its own power it keeps running, so the servos pull its supply down." if c.f.get("brain_ok") is True else volts_seen(c),
        test=lambda c: "Feed only the controller from USB or its own small battery, and take its plus wire off the servo supply. Leave ground joined. If it now keeps running while the servos move, this was it.",
        fix=lambda c: "Give the controller its own regulator or battery, with ground joined to the servos. Start the servos one after another. A 1000 to 2200 uF capacitor at the input of the controller helps with "
                      "short dips. It must be made for at least double the volts there, and plus and minus the right way round, or it bursts."),
    "arduino": dict(
        name="The servos are fed through the Arduino", off=lambda c: True, e=lambda c: 3 if c.arduino else None if c.known else 0,
        why=lambda c: "You said that the servo power goes through the Arduino. It is not made for that and can burn." if c.arduino else "",
        test=lambda c: "Unplug everything and follow the red servo wires. If they end at the 5V pin of the Arduino, this is it.",
        fix=lambda c: "Give the servos their own supply. Only the signal wires and ground go to the Arduino."),
    "signal": dict(
        name="No common ground, or a disturbed signal", off=lambda c: True, e=lambda c: told(c, "lifted_ok", 0, 1) + c.fed - told(c, "touch_stops", 1, 0),
        why=lambda c: together(told(c, "lifted_ok", "", "It also happens in the air, so weight is not the reason."), volts_seen(c) if c.fed else ""),
        test=lambda c: "Switch off and unplug. With the meter on the beep setting, touch minus of the servo supply and GND of the controller. No beep: the ground wire is missing.",
        fix=lambda c: "Join minus of the servo supply and GND of the controller with a wire. Keep signal wires short and away from the thick power wires."),
    "play": dict(
        name="Play in the joint, or a very cheap servo that hunts for its position", e=lambda c: {True: 3, False: -1.5}.get(c.f.get("touch_stops"), .5 * c.fed),
        why=lambda c: "It stops when you hold it lightly. That is typical for play, not for a weak supply." if c.f.get("touch_stops") is True else volts_seen(c) if c.fed else "",
        test=lambda c: "While it shakes, hold the leg lightly with two fingers. If it stops and starts again when you let go, it is play.",
        fix=lambda c: "Tighten the servo and its horn. A thin fibre washer or a rubber band on the joint calms it. If it is only one servo, swap it."),
    "servo": dict(
        name="A servo is damaged or worn out", off=lambda c: c.symptom == "hot", e=lambda c: told(c, "swap_follows", 3, -2) + told(c, "alone_ok", -2, 1.5),
        why=lambda c: told(c, "swap_follows", MOVED, "The fault stayed at its place when you swapped the servo, so the servo is probably fine.")
        or told(c, "alone_ok", "It works well alone, so the servo is probably fine.", "It does not work well even as the only one plugged in."),
        test=lambda c: dict(
            hot="Unplug it and take it off the leg. Turn its arm slowly by hand. If it jams at one place, a gear is broken. Do not plug in a servo that smoked.",
            resets="Rest the body on a box. Unplug one servo at a time and try again. If the resets end without one of them, that servo is bad.",
        ).get(c.symptom, "Switch off and swap two equal servos between two legs. If the fault moves along with the servo, the servo is bad."),
        fix=lambda c: "Put in a new servo of the same type. Before you fasten its arm, let it go to its middle position, and make sure that the leg never pushes against a stop."),
    "horn": dict(
        name="The servo arm sits wrong, or the leg is not calibrated", e=lambda c: told(c, "swap_follows", -1.5, 2.0) + told(c, "lifted_ok", .0, .5),
        why=lambda c: STAYED if c.f.get("swap_follows") is False else told(c, "lifted_ok", "", IN_AIR),
        test=lambda c: "Hold the robot in the air and send all servos to their middle position. Compare left and right. A leg that stands at another angle, or a servo that hums against a stop, has its arm on wrong.",
        fix=lambda c: "Take the arm off that servo, send the servo to its middle, put the arm back on at the angle from the plan, then calibrate. If a servo hums against a stop, switch off at once."),
    "type": dict(
        name="That servo is made for endless turning (a 360 degree servo)", e=lambda c: told(c, "swap_follows", 1, -2), why=lambda c: told(c, "swap_follows", MOVED, STAYED),
        test=lambda c: "Take the leg off that servo and send it to 45, then to 135 degrees. A normal servo stops at both. One that keeps turning is the wrong type.",
        fix=lambda c: "Swap it for the 180 degree version. They look the same, so read the listing."),
    "code": dict(                                # where all servos fail, "works alone" speaks for the amps, not for the program
        name="The program sends that leg something wrong", e=lambda c: (c.symptom == "one_leg") * told(c, "alone_ok", 1, 0) + told(c, "swap_follows", -1.5, .5),
        why=lambda c: told(c, "alone_ok", "The servo works well alone, so look at what it is told when all legs move.") or told(c, "swap_follows", "", STAYED),
        test=lambda c: "Hold the robot in the air and let only this leg move, with nothing else in the program. If it is right alone and wrong with the others, it is the program.",
        fix=lambda c: "Print the angle that is sent to each servo and compare the bad leg with a good one. Look for a wrong pin, a wrong sign or a missing \"else\"."),
    "board": dict(
        name="The servo board is damaged", e=lambda c: told(c, "alone_ok", 0, -1), why=lambda c: "",
        test=lambda c: f"{METER} Is there voltage at the screw terminal of the servo board but none at the servo plugs? Then the board is dead, not the servos.",
        fix=lambda c: "A new servo board. Many small ones are not made for the current of large servos: run thick wires from the supply to the servos, and only the signal through the board."),
    "cable": dict(
        name="A plug or cable is loose or gets pulled", e=lambda c: 0, why=lambda c: "",
        test=lambda c: "Rest the body on a box and switch on. Move one leg at a time and watch the cables. Then wiggle each plug gently. If it resets, you found the place.",
        fix=lambda c: "Take off screen and USB cables before it walks. Give every cable some slack at the joints and fasten the plugs."),
    "polarity": dict(
        name="Plus and minus are swapped, or there is a short circuit", off=lambda c: True, e=lambda c: told(c, "at_once", 3, -2),
        why=lambda c: told(c, "at_once", "It happened the moment the battery was plugged in."),
        test=lambda c: "Leave the battery unplugged. Compare the colours on both halves of the plug: red must meet red. Then, with the meter on the beep setting, touch plus and minus of the robot side. "
                       "A lasting beep means a short circuit.",
        fix=lambda c: "Correct the plug before you connect anything again. Makers do not agree on which side is plus. Put a fuse close to the battery. What smoked has to be replaced."),
    "gait": dict(
        name="The weight is not over the feet that stay on the ground", e=lambda c: dict(race=.5, sinks=-1.5).get((c.L or {}).get("level"), 0) + .5 * (c.volts < 0),
        why=lambda c: f"{load_seen(c)} So strength is probably not the reason." if (c.L or {}).get("level") == "race" else "",
        test=lambda c: "Stop it in the middle of a step, with one foot up, and hold it lightly. If it tips towards the lifted foot, the weight is in the wrong place.",
        fix=lambda c: "Move the body over the other feet before a foot goes up. Take smaller and slower steps, set the feet a little wider, and move the battery to the middle. "
                      "No walk yet? `walk` finds one for this body and gives you its Arduino code."),
}


def fault_dangers(c):
    """What can burn or break, from the numbers of power_check and from the meter. Its own entry, always on top."""
    says = [d for d in (c.P["dangers"] if c.P else []) if not ("Arduino" in d and c.arduino and "arduino" in CONFIRMED[c.symptom])]
    burns = c.high and c.high["burns"]           # what the meter says counts, also when we know nothing about the supply
    if burns and not any("Too many volts" in d for d in says):
        says.insert(0, f"You measured {say(c.high['volts'])} V at the servos, and {c.name} may get {say(c.high['max'])} V at most. It can burn.")
    if not says:
        return []
    volts, fix = "Too many volts" in says[0] or "You measured" in says[0], repair(c.P)
    if burns and not (fix or "").startswith("Put "):
        fix = f"Set the regulator lower, or put one between battery and servos. Measure it before you connect a servo: at most {say(c.high['max'])} V."
    return [dict(id="volts" if volts else "danger", cause="Too many volts for the servos" if volts else "The way it is powered can burn something", why=" ".join(says),
                 test="Unplug the servos first. Then set the multimeter to DC volts and measure plus and minus where the servos get their power." if volts else
                 "Unplug the battery. Look and smell for melted plastic at plugs, breadboard and wires, and for a swollen battery.",
                 fix=fix or "Do not switch it on again before this is changed.", weight=1, danger=True, confirmed=0, of=CONFIRMED[c.symptom]["of"], e=3, off=True)]


def diagnose(symptom, limits=None, power=None, facts=None):
    """Possible causes for a symptom of a built robot, the most likely first: [{id, cause, why, test, fix, weight, first, danger, confirmed, of}]. Show those with `first`,
    at most three. danger: something can burn or break; these stand on top, and every test with the power on waits. weight: only for the order, no probability.
    limits: from limits(), of the servos alone. power: from power_check, with the upper end of the amps: {**check, **check["most"]}. facts: servo, supply, weight_known,
    leg_known, volts_rest, volts_standing, volts_battery, lifted_ok, alone_ok, swap_follows, touch_stops, brain_ok, at_once, skip. Everything but the symptom may be missing."""
    if symptom not in SYMPTOMS:
        raise Problem(f"unknown symptom {symptom!r}. Known: {', '.join(SYMPTOMS)}")
    c, seen = fault_look(symptom, limits, power, facts), {k: n for k, n in CONFIRMED[symptom].items() if k != "of"}
    most, rows = max(seen.values()), []
    for id_, n in seen.items():
        cause = CAUSES[id_]
        e, why = cause["e"](c), cause["why"](c)
        if e is None:
            continue
        danger = e >= 3 and id_ in ("arduino", "polarity")
        if not why:
            why = "None of your numbers speaks for or against it yet."
        elif e <= -1 and "probably fine" not in why and "probably not" not in why:
            why += " That speaks against it."
        # numbers first: half a step of evidence weighs more than all solved cases together
        rows.append(dict(id=id_, cause=cause["name"], why=why, test=cause["test"](c), fix=cause["fix"](c), weight=1 if danger else .9 * min(1, max(0, (e + 2) / 5)) + .08 * n / most,
                         danger=danger, confirmed=n, of=CONFIRMED[symptom]["of"], e=e, off="off" in cause and cause["off"](c)))
    rows.sort(key=lambda x: -x["weight"])
    # battery, regulator and wires share one symptom, low volts. Say it once, then how to tell them apart
    said = set()
    for x in rows:
        if x["e"] > 0 and c.volts > 0 and x["why"] in said:
            x["why"] = "The same low volts can come from here. The test tells them apart."
        said.add(x["why"])
    # advice that nobody confirmed is only shown when a number speaks for it, or when there is little else
    out = fault_dangers(c) + [x for i, x in enumerate(rows) if x["confirmed"] or x["e"] >= 1 or i < 3 and x["e"] >= 0]
    unsafe, shown = any(x["danger"] for x in out), 0
    for x in out:
        e, off = x.pop("e"), x.pop("off")
        x.update(weight=rnd(x["weight"]), first=(x["danger"] or e > -1) and shown < 3)
        shown += x["danger"] or e > -1
        if unsafe and not x["danger"] and not off:                          # a test with the power on must wait while something can burn
            x["test"] = WAIT + x["test"]
    return out


# fact: question, how to find out, needs the robot switched on, option of the command that takes the answer
ASK = {
    "supply": ("What powers the servos, and what sits between battery and servos?", "Read the label of the battery or adapter, and of the regulator if there is one.", False, '--power "WHAT"'),
    "servo": ("Which servos are in the legs?", "The name is on the sticker on the case.", False, "--servo NAME"),
    "volts_standing": ("How many volts reach a servo while the robot stands or tries to?", f"{METER} {BOX}", True, "--volts-standing VOLTS"),
    "weight_known": ("How heavy is the whole robot, with battery?", "Put it on a kitchen scale.", False, "--weight KG"),
    "leg_known": ("How long is a leg?", "Measure from the first joint at the body along the leg to the foot.", False, "--leg METERS"),
    "lifted_ok": ("Does it move as it should when you hold it in the air?", "Hold it by the body, fingers away from the joints.", True, "--lifted-ok yes|no"),
    "touch_stops": ("Does the shaking stop when you hold the leg lightly?", "Two fingers are enough. Do not work against the servo.", True, "--touch-stops yes|no"),
    "brain_ok": ("Does the controller keep running when it has its own power?", "Feed only the controller from USB or a small battery, take its plus wire off the servo supply, leave ground joined.", True,
                 "--brain-ok yes|no"),
    "at_once": ("Did it start the moment you plugged in the battery, or after some minutes?", "Do not plug it in again to find out.", False, "--at-once yes|no"),
    "swap_follows": ("Swap the bad servo with an equal one from another leg. Does the fault move along?", "Switch off before you unplug or swap anything.", True, "--swap-follows yes|no"),
    "alone_ok": ("Does that servo work well when it is the only one plugged in?", "Unplug the others and rest the body on a box.", True, "--alone-ok yes|no"),
}
ASK_FIRST = {
    "sinks": ("servo", "supply", "volts_standing", "weight_known", "leg_known", "lifted_ok"), "shakes": ("supply", "volts_standing", "touch_stops", "lifted_ok", "servo"),
    "resets": ("supply", "brain_ok", "volts_standing", "servo"), "hot": ("at_once", "servo", "supply", "weight_known", "leg_known"),
    "falls": ("servo", "weight_known", "supply", "volts_standing", "leg_known"), "one_leg": ("swap_follows", "alone_ok", "lifted_ok"),
}


def next_question(symptom, limits=None, power=None, facts=None):
    """The one missing fact that would help most: {fact, ask, how}, or None when nothing important is missing or it would need a test that is not safe now."""
    f, unsafe = facts or {}, any(x["danger"] for x in diagnose(symptom, limits, power, facts))
    has = lambda k: f.get(k) is True if k.endswith("_known") else f.get(k) is not None
    fact = next((k for k in ASK_FIRST[symptom] if not has(k) and k not in (f.get("skip") or ()) and not (unsafe and ASK[k][2])), None)
    return fact and dict(fact=fact, ask=ASK[fact][0], how=ASK[fact][1])


def volts_roughly(u):
    """Volts as roughly as we know them, from a bad to a good example of the same supply, in half volts. "" when it gives up, because then nobody knows them. `volts` in web/ask.js."""
    if u["shuts_down"]:
        return ""
    (a, b), v = u["range"]["volts"], u["volts_at_servo"]
    near = lambda x: rnd(2 * x, 0) / 2 if x < 10 else rnd(x, 0)
    hi = near(b)
    lo = min(hi, max(1, near(a)))
    return ("less than 1 V" if b < .95 else f"about {float(f'{v + 1e-9 * (4 * v == int(4 * v)):.1f}'):g} V" if b - a < .4 else f"about {hi:g} V" if lo == hi else f"roughly {lo:g} to {hi:g} V")


def rough(text, u):
    """The same text with the volts as a range: one exact number is more than we know. u: the moment of power_check that it speaks about. `rough` in web/ask.js."""
    v = volts_roughly(u) if u else ""
    return re.sub(r"about ([\d.]+) V (at the servos|reach the servos)(?:, \d+%(?: of (?:their strength|the strength in our table))?)?",
                  lambda m: f"{v} {m[2]}" if v and abs(float(m[1]) - u["volts_at_servo"]) < .06 else m[0], text)


def moment_in(text, power):
    """Which moment of the supply a text of diagnose() speaks about, by the volts it names. `moment` in web/lab.js."""
    m = re.search(r"about ([\d.]+) V reach", text) if power else None
    return next((u for u in (power["stand"], power["walk"], power["start_up"]) if abs(u["volts_at_servo"] - float(m[1])) < .06), None) if m else None


def for_count(quick, k):
    """quick_power() of a body for k times as many servos. `forCount` in web/ask.js."""
    if not quick or k == 1:
        return quick
    x = lambda v: rnd(v * k)
    walk, peak, stall = [x(v) for v in quick["walk"]], [x(v) for v in quick["peak"]], quick["stall"] * k
    need = min(max(peak[1], walk[1] / .7, .55 * stall), stall)
    return {**quick, "stand": x(quick["stand"]), "stand_range": [x(v) for v in quick["stand_range"]], "walk": walk, "peak": peak, "stall": x(quick["stall"]),
            "regulator": math.ceil(need - 1e-9) if need > 2 else math.ceil(2 * need - 1e-9) / 2}


# ------------------------------------------------------------------ limits: how heavy may it be? Only standing, no training

# border: standing load up to which a race is worth the time, from training 64 robots: references/limits.md. The rest is how finely to look.
LIMITS = dict(border=.37, copies=(1.0, .7, .5, .3), legs=(.6, .8, 1.0, 1.2, 1.4, 1.6), step=1.4, fine=1.02, load_fine=1.1, rounds=12)
# Average torque of all servos as a share of what they have, over a walk and at its hardest moment: the middle 80% of those walks of the 64 that passed the exam.
QUICK = dict(walk=(.14, .22), peak=(.24, .43), walks=51, bodies=8)


def leg_limbs(source):
    """The limbs that count as legs when somebody asks for longer ones: the pairs. A spine or a tail belongs to the body."""
    pairs = [l for l in source["limbs"] if l.get("mirror")]
    return pairs or [l for l in source["limbs"] if not l.get("on")]


def leg_length(source):
    """The longest leg, m: the sum of its links, the short one at the hip included."""
    return max((sum(float(np.linalg.norm(k["to"])) for k in l["links"] if "to" in k) for l in leg_limbs(source)), default=0.0)


def longer_legs(source, k):
    """The same robot with every leg link k times as long. Thickness, feet, servos and trunk stay; a longer link weighs more."""
    r = copy.deepcopy(source)
    for l in leg_limbs(r):
        for x in l["links"]:
            sits = x.get("extra", []) + ([x["foot"]] if "foot" in x else []) if "to" in x else []       # what sits on a link moves along with it
            for part, keys in [(x, ("from", "to"))] + [(y, ("at", "from", "to")) for y in sits]:
                part.update({key: [v * k for v in part[key]] for key in keys if key in part})
    return r


PLACES = {2: ("front", "back"), 3: ("front", "mid", "back"), 4: ("front", "second", "third", "back"), 5: ("front", "second", "third", "fourth", "back")}


def leg_pairs(source):
    """The pairs of legs, front to back, if all are alike: then there can be more or fewer of them. The same as legPairs in web/body.js."""
    turns = lambda axis: "level" if isinstance(axis, list) and abs(axis[2]) < 1e-3 else axis        # each leg may lift in its own direction
    used, like = {l["on"] for l in source["limbs"] if l.get("on")}, lambda l: [(turns(k["axis"]), "to" in k, "foot" in k) for k in l["links"]]
    legs = [l for l in source["limbs"] if l.get("mirror") and not l.get("on")]
    if len(legs) < 2 or any(like(l) != like(legs[0]) or any(f"{l['name']}{k}" in used for k in range(len(l["links"]))) for l in legs):
        return []
    return sorted(legs, key=lambda l: -l["at"][0])


def with_legs(source, n):
    """The same robot on n pairs of legs, evenly between the first and the last, with a longer body if they need the room. The same as `pairs` in web/body.js,
    so that a link from the page and the command line mean the same robot."""
    o = copy.deepcopy(source)
    legs = leg_pairs(o)
    m, r4 = len(legs), lambda v: rnd(v, 4)
    if not legs or n not in PLACES:
        raise Problem(f"{source.get('name', 'this robot')} cannot have {2 * n:g} legs: 4, 6, 8 or 10, and only for a body whose legs are all alike")
    n = int(n)
    if n == m:
        return o
    long, mix = max(1, (n - 1) / (m - 1) * .8), lambda a, b, u: [r4(v * (1 - u) + w * u) for v, w in zip(a, b)]
    rest, made = [l for l in o["limbs"] if l not in legs], []
    taken = {l["name"] for l in rest}
    names = PLACES[n] if not taken & set(PLACES[n]) else [f"pair{i + 1}" for i in range(n)]
    for i in range(n):
        x = i / (n - 1) * (m - 1)
        k = min(m - 2, int(x))
        a, b, u = legs[k], legs[k + 1], x - k
        l = copy.deepcopy(a if u < .5 else b)
        l["name"], l["at"] = names[i], mix(a["at"], b["at"], u)
        l["at"][0] = r4(l["at"][0] * long)
        for q, f, g in zip(l["links"], a["links"], b["links"]):
            q.update({key: mix(f[key], g[key], u) for key in ("to", "from", "axis") if isinstance(f.get(key), list) and isinstance(g.get(key), list)})
        made.append(l)
    first = min(o["limbs"].index(legs[0]), len(rest))
    o["limbs"] = rest[:first] + made + rest[first:]
    big = max((s for s in o["body"] if isinstance(s.get("size"), list)), key=lambda s: math.prod(s["size"]), default=None)
    if long > 1 and big:
        half, c = big["size"][0] / 2, big.get("at", [0])[0]
        for s in o["body"]:
            if s is not big and "at" in s:                   # what sits at an end stays there
                x = s["at"][0] - c
                s["at"][0] = r4(s["at"][0] + math.copysign((long - 1) * half, x) if abs(x) > .5 * half else c + x * long)
        big["size"][0] = r4(big["size"][0] * long)
    return o


# Legs out to the side, as spiders and hexapods have them: there the length of a leg says little. What counts is how far out the foot stands from the servo that
# lifts it: that is the lever the weight pulls on. `lifting`, `spread`, `feet_at` and `planted` do the same as in web/body.js, so that page and command line agree.

def lifting(limb):
    """A leg that stands out to the side: its first servo swings it, on a short level piece, the others lift it about one level axis. dict(swing, links: the lifting
    ones, side: the level direction across that axis, out: how far the foot stands from the servo that lifts it, m), or None."""
    swing, *links = limb["links"] if limb.get("mirror") and limb.get("links") else [{}]
    axis = links[0]["axis"] if links else None
    a = axis if isinstance(axis, list) else {"roll": (1, 0, 0), "pitch": (0, 1, 0)}.get(axis)
    if swing.get("axis") != "yaw" or "to" in swing and abs(swing["to"][2]) > .3 * math.hypot(*swing["to"]) or not a or abs(a[2]) > .05 * math.hypot(*a) or any("to" not in k or k["axis"] != axis for k in links):
        return None
    n = math.hypot(a[0], a[1])
    way = sum((k["to"][1] * a[0] - k["to"][0] * a[1]) / n for k in links)
    k = (-1 if (way or swing.get("to", (0, 0, 0))[1]) < 0 else 1) / n
    return dict(swing=swing, links=links, side=(-a[1] * k, a[0] * k), out=abs(way))


def spread(source):
    """How far out the feet stand from the servos that lift them, along the floor, m. 0 if the legs are under the body."""
    return max((l["out"] for l in map(lifting, source["limbs"]) if l), default=0.0)


def feet_at(source, out):
    """The same robot with its feet so far out. The legs stay as long as they are and the body as high as it is, only the angles change, as on the bench. Where the
    legs do not reach that far the body comes down, to half at the most, and from there on the legs get longer."""
    was, o, r4 = spread(source), copy.deepcopy(source), lambda v: rnd(v, 4)
    if not was or abs(out - was) < 1e-4:
        return source
    for l in filter(None, map(lifting, o["limbs"])):
        links, side, y = l["links"], l["side"], l["out"] * out / was
        at, drop = lambda k: k["to"][0] * side[0] + k["to"][1] * side[1], -sum(k["to"][2] for k in links)
        size = lambda k: math.hypot(at(k), k["to"][2])

        def grow(q):
            for k in links if q > 1 else ():
                k.update({f: [r4(v * q) for v in k[f]] for f in ("to", "from") if f in k})

        def move(k, p, z):
            d = p - at(k)
            k["to"] = [r4(k["to"][0] + d * side[0]), r4(k["to"][1] + d * side[1]), r4(z)]
        if len(links) > 2:                                   # too many joints for one answer
            grow(y / l["out"])
            continue
        a, b = links[0], links[1] if len(links) > 1 else None
        knee, share = -1 if b and at(a) * drop + a["to"][2] * l["out"] < 0 else 1, .97 if b else 1          # the knee stays on its side, and never gets straight
        grow(math.hypot(y, .5 * drop) / (share * (size(a) + (size(b) if b else 0))))
        A, B = size(a), size(b) if b else 0
        low = math.sqrt(max(0, (share * (A + B)) ** 2 - y ** 2))
        h = min(drop, low) if b else low
        d = math.hypot(y, h)
        if not b:
            move(a, y, -h)
            continue
        t = math.atan2(-h, y) + knee * math.acos(min(1, max(-1, (A * A + d * d - B * B) / (2 * A * d))))
        p, z = A * math.cos(t), A * math.sin(t)
        move(a, p, z)
        move(b, y - p, -h - z)
    return o


def planted(source):
    """For the question whether it stands as somebody built it: its feet stay where they are. `_ease` pulls feet in as long as every joint keeps room for a step;
    a swinging servo close to its end has none, and standing does not load that servo."""
    o = copy.deepcopy(source)
    for l in filter(None, map(lifting, o["limbs"])):
        a, b = l["swing"].get("range", (-45, 45))
        l["swing"]["range"] = [a, rnd(-.16 * a, 4)] if -a > b else [rnd(-.16 * b, 4), b]
    return o


def upper_lower(source):
    """The longest leg as people measure it, m: upper plus lower leg, without a first piece that only goes out to the side. `leg_length` counts that piece too.
    `measure` in web/body.js."""
    best = 0.0
    for l in source["limbs"]:
        links = [k for k in l["links"] if "to" in k] if l.get("mirror") else []
        while len(links) > 1 and links[0]["axis"] != links[-1]["axis"] and abs(links[0]["to"][2]) < .3 * math.hypot(*links[0]["to"]):
            links = links[1:]
        best = max(best, sum(math.hypot(*k["to"]) for k in links))
    return best or leg_length(source)


def fitted(source, ref):
    """A built-in body in the size of its servos, until somebody gives a size. Nobody builds a hexapod with 19 cm legs on 9 g servos: on the small ones it comes with legs
    and body of two thirds, on the big ones half as large again. The same as `fitted` in web/body.js, with its reasons."""
    tiny = lambda s: servo(s or "MG996R")["mass"] < .03
    if tiny(source.get("servo")) == tiny(ref):
        return source
    size, load = (.68, .45) if tiny(ref) else (1.5, 2)
    o, r4 = copy.deepcopy(source), lambda v: rnd(v, 4)
    grow = lambda d, *keys: d.update({k: [r4(v * size) for v in d[k]] if isinstance(d[k], list) else r4(d[k] * size) for k in keys if k in d})
    for l in o["limbs"]:
        grow(l, "at")
        for k in l["links"]:
            grow(k, "to", "from")
    for x in o["body"]:
        grow(x, "size", "at", "to", "from", "radius", "length", "width")
        if not x.get("ghost"):
            x.update(mass=r4(x["mass"] * load)) if "mass" in x else x.update(density=r4(x.get("density", PRINTED) * load))
    return o


def heavier_trunk(source, k):
    """The same robot with everything in the trunk but its servos k times as heavy. Decoration keeps its gram."""
    r = copy.deepcopy(source)
    for x in r["body"]:
        if not x.get("ghost"):
            x.update(mass=k * x["mass"]) if "mass" in x else x.update(density=k * float(x.get("density", PRINTED)))
    return r


class Scales:
    """One body at any total weight: extra or missing weight goes into the trunk, without building the model again. It stands as the robot of
    that weight would: the heavier, the closer the feet (`_ease`)."""

    def __init__(self, robot, threads=None):
        self.r, self.loose = robot, with_play(robot, robot.play, fine=False)
        self.sim, m = Sim(self.loose, threads), robot.model
        self.trunk = weights(robot)["trunk"]
        self.bare = robot.mass - self.trunk                 # servos and legs: nothing lighter can exist
        on = [(robot.servos[n]["mass"], m.body_pos[m.jnt_bodyid[m.joint(n).id]]) for n in robot.names if m.body_parentid[m.jnt_bodyid[m.joint(n).id]] == robot.root]
        b, own = m.body_mass[robot.root], sum(x for x, _ in on)
        self.at = (b * m.body_ipos[robot.root] - sum((x * p for x, p in on), np.zeros(3))) / (b - own) if b - own > 1e-6 else m.body_ipos[robot.root].copy()
        self.known = {}

    def close(self):
        self.sim.close()

    def _weigh(self, model, more):
        m, b = model.__copy__(), self.r.root
        old = m.body_mass[b]
        m.body_ipos[b] = (old * m.body_ipos[b] + more * self.at) / (old + more)
        m.body_inertia[b] *= (old + more) / old              # not exact, and nothing that stands notices
        m.body_mass[b] = old + more
        mujoco.mj_setConst(m, mujoco.MjData(m))
        return m

    def weigh(self, total, strength=1.0):
        """(robot, its model with loose gears) at this total weight, kg. Weaker servos ask for closer feet too."""
        key = round(total, 6), strength
        if key not in self.known:
            more = max(total, self.bare + 1e-4) - self.r.mass
            r = copy.copy(self.r)
            r.model, r.home, r.eased = self._weigh(self.r.model, more), self.r.drawn.copy(), 0.0
            r.mass, r.full = self.r.mass + more, self.r.full * strength
            d = mujoco.MjData(r.model)
            r._ease(r.model, d)
            d.qpos[:] = r.home
            mujoco.mj_forward(r.model, d)
            r._feet(r.model, d)                              # where they stand now: getting up asks for it
            self.known[key] = r, self._weigh(self.loose.model, more)
        return self.known[key]

    def test(self, jobs, seconds=4.0, rise=False):
        """jobs: (total weight, strength). The exam's test of standing in one world each, without its random weights: 4 s on a floor without grip and on
        one with grip. rise: its test of getting up instead, into the pose of full strength. Per job: did it hold on both, or get up on one of them, because who says
        "it cannot" must be sure; and the average torque of every servo as a share of what it has left."""
        E, W, starts, way, tall = EXAM, [], [], [], []
        for total, s in jobs:
            r, model = self.weigh(total, 1.0 if rise else s)
            U, h = way_up(r, r.home[r.qadr])[0] if rise else r.home[r.qadr][None], self.loose.home.copy()
            h[self.loose.qadr], h[self.loose.fq + 2] = U[0], on_floor(r, U[0])
            k = np.full(self.r.nu, s) if rise else s * self.r.firm
            for mu in (E["slippery"], E["grippy"]) if rise else (E["no_grip"], E["grip"]):
                m = model.__copy__()
                m.actuator_forcerange[:] *= k[:, None]
                m.actuator_gainprm[:, 0] *= k
                m.actuator_biasprm[:, 1] *= k
                m.geom_friction[:, 0] = mu
                hard_floor(m)
                W.append(m), starts.append(self.loose.start_state(h)), way.append(U), tall.append(r.home[r.fq + 2] + r.lift)
        policy = lambda k, qpos, qvel, alive: np.array([U[min(k, len(U) - 1)] for U in way])
        policy.n = len(W)
        M = self.sim.run(None, len(way[0]) * CTRL_DT if rise else seconds, models=W, starts=np.array(starts), policy=policy, path=True, low=-1)
        end = M["path"][:, -1]
        ok = ~M["fell"] & (end[:, 2] >= E["risen" if rise else "held"] * np.array(tall)) & (end[:, 4] > E["level"])
        ok &= M["drag"] < .5                                 # a low trunk that lies on the floor: then the floor carries it, whatever it weighs
        ok = ok.reshape(-1, 2)
        return ok.any(1) if rise else ok.all(1), (M["torque_rms"] * (1 if rise else self.r.firm) / self.r.full).reshape(len(jobs), 2, -1).max(1)

    def limit(self, strength=1.0, near=()):
        """(heaviest total weight that holds, heaviest that is worth a race) at this strength, kg; None if even the bare servos and legs are too much.
        near: weights to look at first. Each round adds a few weights where the answer still lies between two that are far apart."""
        L, seen, tell = LIMITS, {}, lambda todo: sorted({round(max(x, self.bare + 1e-4), 6) for x in todo} - set(seen))
        todo = tell(near) or tell(self.bare * L["step"] ** k for k in range(9))
        between = lambda a, b, n: [a * (b / a) ** (i / (n + 1)) for i in range(1, n + 1)]
        for _ in range(L["rounds"]):
            for total, ok, load in zip(todo, *self.test([(x, strength) for x in todo])):
                seen[total] = bool(ok), float(load.max())
            at = sorted(seen)
            sinks = next((x for x in at if not seen[x][0]), None)
            up = [x for x in at if seen[x][0] and (sinks is None or x < sinks)]
            cool = [x for x in up if seen[x][1] <= L["border"]]
            todo = []
            if not up:                                       # too heavy: look below, down to the bare servos and legs
                if at[0] <= self.bare + 2e-4:
                    return None, None
                todo += [self.bare, *between(self.bare, at[0], 3)]
            elif sinks is None:
                todo += [at[-1] * L["step"] ** k for k in (1, 2, 3)]
            elif sinks / up[-1] > L["fine"]:
                todo += between(up[-1], sinks, 3)
            over = next((x for x in at if cool and x > cool[-1]), None)
            if up and not cool and up[0] > self.bare + 2e-4:
                todo += [self.bare, *between(self.bare, up[0], 2)]
            elif cool and over and over / cool[-1] > L["load_fine"]:
                todo += between(cool[-1], over, 2)
            todo = tell(todo)
            if not todo:
                break
        if not cool:
            return up[-1], None
        if over is None or not seen[over][0]:                # it sinks before the load gets too high
            return up[-1], cool[-1]
        a, b = seen[cool[-1]][1], seen[over][1]
        return up[-1], cool[-1] + (over - cool[-1]) * (L["border"] - a) / (b - a)


def sized(source, servo_name=None, total=None, leg=None):
    """A robot.json as somebody describes it: this servo everywhere, this total weight (kg), this leg length (m). Also returns what servos and legs alone
    weigh if that is more than the total, else None: then the trunk weighs next to nothing."""
    r = with_servo(source, servo_name) if servo_name else copy.deepcopy(source)
    if leg:
        r = longer_legs(r, leg / leg_length(r))
    if not total:
        return r, None
    now = Robot(r)
    trunk = Robot(heavier_trunk(r, 2)).mass - now.mass       # what gets heavier: not the decoration, and a battery drawn as decoration weighs something too
    bare = now.mass - trunk
    return heavier_trunk(r, max(total - bare, .001) / trunk), bare if total < bare else None


def short_list(robot, most=8, threads=None):
    """Which servos to try first, of the many in the table: those that people really use (`seen`; three times for the kind the robot has, because a bus servo needs another
    board) and that hold this robot without overheating while it only stands, at most `most`, from weak to strong. Also the best known one that does not, weaker than all of
    them, to show where the limit is. The page: `shortlist` in engine.js."""
    bus = bool(robot.servos[robot.names[0]].get("bus"))
    names, good, weak = sorted(SERVOS, key=lambda n: (-SERVOS[n]["seen"] * (3 if bool(SERVOS[n].get("bus")) == bus else 1), moves(SERVOS[n]))), [], []
    for n in names:
        if len(good) >= most:
            break
        r = Robot(robot.source, robot.terrain, n)                            # with the weight of these servos
        if isinstance(r.source, dict):
            sc = Scales(r, threads)
            ok, load = sc.test([(r.mass, 1.0)])
            sc.close()
            fine = ok[0] and load[0].max() <= EXAM["hot"]
        else:                                                                # a file without our drawing: the exam's own test
            sim = Sim(with_play(r, r.play, fine=False), threads)
            s = stand(r, sim, r.home[r.qadr], np.random.default_rng(5))
            sim.close()
            fine = min(s["held_no_grip"], s["held_grip"]) >= EXAM["half"] and max(s["load"].values()) <= EXAM["hot"]
        (good if fine else weak).append(n)
    good.sort(key=lambda n: moves(SERVOS[n]))
    below = next((n for n in weak if not good or moves(SERVOS[n]) < moves(SERVOS[good[0]])), None)
    return good, below


def like_posts(out):
    """Its legs stand like posts, so its servos carry next to nothing, however heavy it gets: Sesame is such a robot. Then its limits say nothing about the servos. `posts` in ask.js."""
    m = out["max_kg"]
    return bool(m["race"] and m["race"] > .95 * m["holds"] and out["load"] < .05)


def limits_say(r, out, bare, strength=1.0):
    """The answer in plain sentences. holds and race are limits of standing: no sentence may promise a walk. strength: what a weak supply leaves the servos."""
    kg = lambda x: f"{x:.2f} kg" if x < 10 else f"{x:.1f} kg"
    n, m, cm = f"{r.nu} {out['servo']}" if out["servo"] in SERVOS else f"{r.nu} servos ({out['servo']})", out["max_kg"], f"{out['leg'] * 100:.0f} cm"
    n += "" if strength == 1 else f", with {strength:.0%} of their torque,"
    if m["holds"] is None:
        return [f"{n} cannot hold up this robot with {cm} legs, however light its body is: servos and legs alone weigh {kg(bare)}. Shorter legs or stronger servos."]
    first = f"In simulation {n} hold this robot up to {kg(m['holds'])} in all with {cm} legs. Yours, at {kg(r.mass)}, " + dict(
        sinks="is too heavy: its legs give way.", doubtful="stands, but has little left for walking.", race="has enough left to make a race worthwhile.")[out["level"]]
    says = [first]
    if out["posts"]:
        return ["Its legs stand like posts, so its servos carry almost nothing while it stands. That says little about how heavy it may be, and nothing about walking."] + (
            ["It cannot get up by itself: lift it onto its feet, also after every fall."] if out["gets_up"] is False else [])
    if out["gets_up"] is False and out["level"] != "sinks":  # None: on two or three feet it is balance that decides
        says.append("It holds this pose, but it cannot get up by itself: lift it onto its feet, also after every fall.")
    if out["level"] == "doubtful" and out["load"] > EXAM["hot"]:
        says.append(f"Just standing, its hardest-working servo ({out['joint']}) takes {out['load']:.0%} of its strength. More than half makes a servo too hot if it stands for long, in bad cases within a few minutes.")
    if m["race"] is None:
        says.append("Even with an empty body it would have too little left for walking. Shorter legs or stronger servos.")
    elif out["level"] != "race":
        says.append(f"For a race it should weigh {kg(m['race'])} or less, or get shorter legs or stronger servos.")
    return says


def limits(robot, servo_name=None, legs=None, threads=None, progress=None, strength=1.0):
    """How heavy may this robot be on these servos? Only its standing is simulated, nothing learns. robot: a robot.json as a dict, or a Robot made of one.
    legs: leg lengths for the chart, m. progress: called with the answer so far, the point for this robot first. strength: the share of their torque that a weak
    supply leaves the servos (limits_fed works it out); it changes `level`, `load` and `says`, not the limits. The keys: references/limits.md. It never says that a
    robot walks."""
    source = robot.source if isinstance(robot, Robot) else robot
    if not isinstance(source, dict):
        raise Problem("limits needs a robot.json: in a MuJoCo or URDF file it is not clear what is leg, servo or trunk. Use `check` or `walk` for it")
    source = with_servo(source, servo_name or getattr(robot, "servo_name", None)) if servo_name or isinstance(robot, Robot) and robot.servo_name else source
    r = Robot(source)
    if len(r.feet) < 2:
        raise Problem("fewer than two feet reach the floor, so there is nothing that could carry it")
    L, own, kg = LIMITS, leg_length(source), lambda x: None if x is None else round(x, 3)
    sc = Scales(r, threads)
    ok, load = sc.test([(r.mass, strength)])
    holds, race = sc.limit()
    h, q = (holds, race) if strength == 1 else sc.limit(strength)
    k, name = int(load[0].round(4).argmax()), max(r.names, key=lambda n: [r.servos[m]["name"] for m in r.names].count(r.servos[n]["name"]))
    level = "sinks" if not ok[0] or h is None else "race" if q and r.mass <= q else "doubtful"
    s, gets_up = r.servos[name], None
    if len(r.feet) >= 4:                                     # with a tenth to spare: the exam wants nine of ten changed copies to get up
        gets_up = bool(ok[0] and sc.test([(r.mass, .9 * strength)], rise=True)[0][0])
    out = dict(servo=s["name"], basis=s.get("basis", "yours"), mass=kg(r.mass), leg=round(own, 4), level=level, load=round(float(load[0, k]), 3), joint=r.names[k], gets_up=gets_up,
               max_kg=dict(holds=kg(holds), race=kg(race)), copies=[dict(strength=1, holds=kg(holds), race=kg(race))], chart=[])
    out["posts"] = like_posts(out)
    out["says"] = limits_say(r, dict(out, max_kg=dict(holds=kg(h), race=kg(q))), sc.bare, strength)
    here = dict(leg=round(own, 4), holds=kg(holds), race=kg(race), bare=kg(sc.bare))
    tell = lambda: progress and progress(copy.deepcopy(out))
    tell()
    near = lambda h, q, x: [v * x * y for v in (h, q) if v for y in (.85, 1.0, 1.18)]
    for weak in L["copies"][1:]:
        a, b = sc.limit(weak, near(holds, race, weak)) if holds else (None, None)
        out["copies"].append(dict(strength=weak, holds=kg(a), race=kg(b)))
    tell()
    sc.close()
    want = sorted(legs or [own * x for x in L["legs"]])
    for side in ([x for x in want if x > own * 1.001], [x for x in want if x < own * .999][::-1]):
        h, q, last = holds, race, own
        for x in side:                                       # outwards from this robot: the neighbor tells where to look
            other = Scales(Robot(longer_legs(source, x / own)), threads)
            a, b = other.limit(1.0, near(h, q, last / x))
            other.close()
            # the pose changes in steps, so a longer leg can come out a little stronger than a shorter one. Never promise that
            pick = (lambda new, old: None if None in (new, old) else min(new, old)) if x > own else (lambda new, old: max(new or 0, old or 0) or None)
            h, q = pick(a, h), pick(b, q)
            out["chart"].append(dict(leg=round(x, 4), holds=kg(h), race=kg(q), bare=kg(other.bare)))
            last = x
            tell()
    out["chart"] = sorted(out["chart"] + [here] * (not legs or any(abs(x / own - 1) <= .001 for x in want)), key=lambda c: c["leg"])
    tell()
    return out


def quick_power(robot, servo_name=None, threads=None):
    """Amps before any training. Standing is simulated; walking is an estimate from the walks behind QUICK: how hard servos worked there, as a share of their strength."""
    source = robot.source if isinstance(robot, Robot) else robot
    r = robot if isinstance(robot, Robot) and not servo_name else Robot(source, servo_name=servo_name)
    volts = {r.servos[n].get("volts") for n in r.names}
    if r.amps is None or len(volts) != 1 or None in volts:
        return None
    v, stalled, least, most = volts.pop(), float(r.amps.sum()), *np.array([idle_share(r.servos[n]) for n in r.names]).T
    amps = lambda idle, share: float((r.amps * (idle + (1 - idle) * share)).sum())
    sc = Scales(r, threads)
    ok, load = sc.test([(r.mass, 1.0)])
    sc.close()
    hold = np.array([HOLD["bus" if r.servos[n].get("bus") else "pwm"] for n in r.names]).T
    few, stand = (float((r.amps * (HOLD["rest"] + h * load[0])).sum()) for h in hold)             # it only holds: nothing turns. Count with the upper end, as for walking
    walk, peak = ([round(max(amps(i, x), low), 2) for i, x, low in zip((least, most), QUICK[k], (few, stand))] for k in ("walk", "peak"))
    regulator = min(max(peak[1], walk[1] / .7, .55 * stalled), stalled)      # as `need` in power_check: the hardest moment, walking on a BEC that gives 70% of its label, all servos starting at once
    regulator = math.ceil(regulator) if regulator > 2 else math.ceil(regulator * 2) / 2
    notes = [f"An estimate. The shares for walking come from {QUICK['walks']} trained walks of {QUICK['bodies']} robots in simulation; nobody measured a real one."]
    if any(stall_amps(r.servos[n])[1] for n in r.names):
        notes.append("No believable stall current is listed for this servo, so that is an estimate too.")
    if not ok[0]:
        notes.append("It cannot stand on these servos, so the figures for standing and walking mean little.")
    return dict(volts=v, stand=round(stand, 2), stand_range=[round(few, 2), round(stand, 2)], walk=walk, peak=peak, stall=round(stalled, 1), regulator=regulator, cells=cells_for(v), notes=notes)


def holds_at(copies, share, what="holds"):
    """The heaviest total that holds with this share of the strength (what="race": that is worth a race), from the copies of limits(): straight lines between
    them, and below the weakest one down to nothing."""
    at = sorted([(c["strength"], c[what] or 0.0) for c in copies] + [(0.0, 0.0)])
    return float(np.interp(share, *zip(*at)))


def fed_level(out, stand, walk, level=None):
    """The level if so much of the strength is left while it stands, and while it walks. "drops": it stands, and goes down when it walks.
    level: what the simulation says about standing with `stand`, where that was asked; else the limits of the copies tell."""
    carries = lambda share, what="holds": share > 0 and holds_at(out["copies"], share, what) * 1.001 >= out["mass"]
    level = level or ("sinks" if not carries(stand) else "race" if carries(stand, "race") else "doubtful")
    if level != "sinks" and walk < .97 * stand and not carries(walk):
        return "drops"
    return "doubtful" if level == "race" and not carries(walk, "race") else level


def with_supply(out, check):
    """Servos and supply together. out: limits() at the strength that is left while it stands, check: power_check. The lower end of the amps decides, the upper end only warns.
    level: sinks, drops, doubtful or race; alone: the same if the volts did not fall; bad_example and good_example: with a poor and with a very good supply of this name.
    The page does the same sum: `judge` in web/ask.js."""
    # below half of its strength a servo counts as off, because the chip inside stops: hexapods with 18 strong servos on 4 AA went down in the forum too. Half is our choice
    alive = lambda strength: 0.0 if strength < OFF else min(1.0, strength)
    left = lambda x: 0.0 if x["shuts_down"] else alive(x["strength"])                       # a supply that gives up leaves nothing: the servos reset
    level = "sinks" if not left(check["stand"]) else fed_level(out, left(check["stand"]), left(check["walk"]), out["level"])
    level = "drops" if check["peak"]["shuts_down"] and level != "sinks" else "doubtful" if level == "race" and check["verdict"] == "no" else level
    ends, rank = [fed_level(out, *(alive(c[k]["range"]["strength"][i]) for k in ("stand", "walk"))) for c, i in ((check["most"], 0), (check, 1))], ["sinks", "drops", "doubtful", "race"].index
    return dict(level=level, alone=fed_level(out, 1, 1), bad_example=min(level, ends[0], key=rank), good_example=max(level, ends[1], key=rank))


def limits_fed(robot, supply, legs=None, threads=None, progress=None, count=None):
    """limits() on a battery, together with quick_power(). supply: from find_supply. Amps pull the volts down, a servo loses strength with its volts, and the robot
    sinks. Standing asks for few amps and walking for many, so one that stands can still go down. Two keys more than limits(): `power` and `supply`. `max_kg`,
    `copies` and `chart` stay what the servos hold when the volts do not fall. count: how many servos this supply feeds, if there is one for each half of them."""
    r = robot if isinstance(robot, Robot) else Robot(robot)
    power, names = quick_power(r, threads=threads), [r.servos[n]["name"] for n in r.names]
    if not power:
        return dict(limits(r, None, legs, threads, progress), power=None, supply=dict(read=supply["read"], unsure=supply["unsure"], verdict=None))
    s = r.servos[r.names[names.index(max(names, key=names.count))]]
    fed_power = for_count(power, (count or r.nu) / r.nu)
    c = power_check(supply, s, count or r.nu, fed_power)
    out = limits(r, None, legs, threads, progress, min(1.0, c["stand"]["strength"]))
    told = lambda x, k: None if x["shuts_down"] else x["range"][k]           # when it gives up, nobody knows the volts
    moment = lambda x: dict(amps=x["amps"], limit=x["limit"], shuts_down=x["shuts_down"], volts=told(x, "volts"), strength=told(x, "strength"), minutes=told(x, "minutes"))
    fed = with_supply(out, c)
    out.update(level="sinks" if fed["level"] == "drops" else fed["level"], power=power, supply=dict(
        read=supply["read"], kind=supply["source"]["kind"], unsure=c["unsure"], others=[x["read"] for x in supply["others"]], verdict=c["verdict"],
        gives_up=c["why"] if any(c[k]["shuts_down"] for k in ("stand", "walk", "peak")) else None, perhaps=c["why"].startswith("Perhaps enough"), asks=fed_power["walk"], dangers=c["dangers"], fix=c["fix"], **fed,
        stand=moment(c["stand"]), walk=moment(c["walk"]), peak=moment(c["peak"]), most={k: moment(x) for k, x in c["most"].items()}, start_up=moment(c["start_up"]), all_stalled=moment(c["all_stalled"])))
    return out


# ------------------------------------------------------------------ what comes out

HERE = Path(__file__).resolve().parent


def fps_frames(robot, states, fps=30):
    """Every body's pose at `fps`, from full-physics states."""
    m, d = robot.model, mujoco.MjData(robot.model)
    dt = robot.model.opt.timestep
    n = int(len(states) * dt * fps)
    P, on = [], []
    for k in range(n):
        s = states[min(len(states) - 1, int(k / fps / dt))]
        d.qpos[:] = s[1:1 + m.nq]
        d.qvel[:] = 0
        mujoco.mj_forward(m, d)
        P.append(np.concatenate([d.xpos, d.xquat], 1))
        on.append([d.sensor(f"foot{i}_on").data[0] > 0 for i in range(len(robot.feet))])
    return np.array(P), np.array(on)


def hexcolor(c):
    return "#" + "".join(f"{int(round(255 * float(v))):02x}" for v in c[:3])


def scene_robot(robot, states, facts, meshes, lane=0.0):
    m = robot.model
    P, on = fps_frames(robot, states)
    scale, frames = packed(P)
    geoms, best = [], (0, [.9, .45, .2])
    visual = any(m.geom_group[g] == 2 and m.geom_type[g] == 7 for g in range(m.ngeom))
    for g in range(m.ngeom):
        if m.geom(g).name.startswith("ground") or m.geom_rgba[g, 3] == 0 or m.geom_type[g] in (0, 1):
            continue
        if visual and m.geom_group[g] == 3:      # collision shapes hide behind the visual ones
            continue
        c = m.mat_rgba[m.geom_matid[g]] if m.geom_matid[g] >= 0 else m.geom_rgba[g]
        e = dict(b=int(m.geom_bodyid[g]), t=int(m.geom_type[g]), s=[round(float(v), 5) for v in m.geom_size[g]],
                 p=m.geom_pos[g].round(5).tolist(), q=m.geom_quat[g].round(5).tolist(),
                 c=[round(float(v), 3) for v in c[:3]])
        if e["t"] == 7:
            i = m.geom_dataid[g]
            v = m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i] + m.mesh_vertnum[i]]
            f = m.mesh_face[m.mesh_faceadr[i]:m.mesh_faceadr[i] + m.mesh_facenum[i]]
            k = float(max(np.abs(v).max(), 1e-6) / 32000)
            short = len(v) < 65536
            mesh = dict(s=k, u=int(short), v=base64.b64encode((v / k).round().astype("<i2").tobytes()).decode(),
                        f=base64.b64encode(f.astype("<u2" if short else "<i4").tobytes()).decode())
            if mesh not in meshes:               # four legs, one shape
                meshes.append(mesh)
            e["m"] = meshes.index(mesh)
        if m.geom_rbound[g] > best[0] and max(c[:3]) - min(c[:3]) > .15:
            best = (m.geom_rbound[g], c)
        geoms.append(e)
    return dict(name=robot.name, nb=m.nbody, root=int(robot.root), scale=scale, lane=lane, geoms=geoms,
                frames=frames, facts=facts, color=hexcolor(best[1]),
                feet=[dict(name=foot_label(m.body(b).name),
                           on="".join("1" if v else "0" for v in on[:, i])) for i, (b, _, _) in enumerate(robot.feet)])


def packed(P):
    """Poses as the page reads them: 16 bits a number. -> (metres per unit, text)"""
    scale = float(max(np.abs(P[:, :, :3]).max(), .5) / 32000)
    return scale, base64.b64encode(np.concatenate([P[:, :, :3] / scale, P[:, :, 3:] * 32000], 2).round().astype("<i2").tobytes()).decode()


def foot_label(name):
    base, _, side = name.rpartition("_")
    return f"{base.rstrip('0123456789')} {side}" if side in ("L", "R") and base else name[:11]


MUJOCO_JS = "https://cdn.jsdelivr.net/npm/@mujoco/mujoco@4.2.0/mujoco.js"      # DeepMind's own browser build, 1.5 MB; loaded on click


def live(robot, gait, balls=3):
    """What the 3D page needs to simulate this robot by itself: the model as XML and the gait. None if the model needs mesh files."""
    s, m = robot.spec.copy(), robot.model
    for b in s.bodies[1:]:                       # weights stay as they are when the decoration goes
        i = mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_BODY, b.name)
        b.explicitinertial, b.mass, b.ipos, b.iquat, b.inertia = (1, m.body_mass[i], m.body_ipos[i], m.body_iquat[i], m.body_inertia[i]) if i >= 0 else (
            1, 0, [0, 0, 0], [1, 0, 0, 0], [0, 0, 0])        # it was merged into its parent, which has its weight
        b.fullinertia = [math.nan, 0, 0, 0, 0, 0]
    for g in list(s.geoms):
        if g.type == G.mjGEOM_MESH and not (g.contype or g.conaffinity):
            s.delete(g)
    if any(g.type == G.mjGEOM_MESH for g in s.geoms):
        return None
    for things in (s.meshes, s.sensors, s.keys, s.lights, s.textures, s.materials):
        for x in list(things):
            s.delete(x)
    s.meshdir = s.texturedir = ""                # no name of a folder on this computer in a page that is sent to friends
    for g in s.geoms:
        g.material = ""
    size = float(np.clip(.22 * robot.height, .012, .09))
    for k in range(balls):                       # something to throw at it; they wait far away
        b = s.worldbody.add_body(name=f"ball{k}", pos=[-50, 3 * k, size])
        b.add_freejoint()
        g = b.add_geom(type=G.mjGEOM_SPHERE, size=[size, 0, 0], mass=.06 * robot.mass)
        g.contype, g.conaffinity, g.friction = 3, 3, [.8, .01, .001]
    try:
        mm = s.compile()
        xml = s.to_xml()
    except ValueError:
        return None
    n = lambda a, k=5: np.round(np.array(a, float), k).tolist()
    volts = {v.get("volts") for v in robot.servos.values()}
    return dict(mjs=MUJOCO_JS, xml=xml, root=int(robot.root), fq=int(robot.fq), fv=int(robot.fv), yaw0=round(math.atan2(robot.R0[1, 0], robot.R0[0, 0]), 6),
                height=robot.height, lift=robot.lift, mass=robot.mass, qpos=n(robot.home, 6), lo=n(robot.range[:, 0]), hi=n(robot.range[:, 1]), stall=n(robot.stall), full=n(robot.full), speed=n(robot.speed),
                qadr=[int(i) for i in robot.qadr], dadr=[int(i) for i in robot.dadr], amps=None if robot.amps is None else n(robot.amps),
                idle=.1 if robot.amps is None else round(float(robot.idle @ robot.amps / robot.amps.sum()), 4),
                volts=volts.pop() if len(volts) == 1 else None, names=robot.names, balls=[int(mm.body(f"ball{k}").id) for k in range(balls)], ball=size,
                gait=dict({k: n(gait[k]) for k in ("off", "sin", "cos", "sin2", "cos2", "fb")}, freq=gait["freq"], drive=gait.get("drive")))


def write_viewer(path, robots, title, about, size, meshes, ground=(), sheet=None):
    data = dict(title=title, about=about, robots=robots, fps=30, size=size, meshes=meshes, ground=list(ground), sheet=sheet)
    page = (HERE / "viewer.html").read_text(encoding="utf-8").replace("<title>itwalks<", f"<title>{escape(title)} · itwalks<")
    if sheet:                                                # what a slow line shows before the data is there
        for a, b in (('<body class="wait">', f'<body class="wait sheet {sheet["tone"]}">'), ('id="sheet" hidden', 'id="sheet"'), ('id="title">', f'id="title">{escape(title)}'), ('id="verdict">', f'id="verdict">{escape(sheet["verdict"])}'),
                     ('id="lead">', 'id="lead">Loading the robot ...')):
            page = page.replace(a, b, 1)
    text = json.dumps(data, separators=(",", ":")).replace("<", "\\u003c")
    Path(path).write_text(page.replace("/*DATA*/null", text), encoding="utf-8")


UNBUILT = "Simulation. Nobody has built this one yet."


def shown(name):
    """The name of a file or folder, as one would write it on a sheet of paper."""
    s = re.sub(r"[-_\s]+", " ", name).strip() or "robot"
    return s[:1].upper() + s[1:]


def in_words(res):
    """The verdict as one tells it to somebody at the table. -> (tone, one line, one line below)"""
    D, todo = res["disturbed"], res.get("problems", [])
    if res["verdict"] == "DOES NOT WALK":
        why = re.split(r"(?<=[^0-9A-Z][a-z0-9)])\. |; ", todo[0])[0].rstrip(".") + "." if todo else ""
        return "bad", "It does not walk yet.", why if len(why) <= 230 else why[:226].rsplit(" ", 1)[0] + " ..."
    lost = D["worlds"] - D["walked"]
    kept = "Slippery floors, weak servos and a nudge " + ("did not stop it." if not lost else "rarely stop it." if D["walked"] >= EXAM["clean"] * D["worlds"] else f"stop it in {lost} of {D['worlds']} worlds.")
    if res["verdict"] == "WALKS":
        return "good", "It walks.", kept
    n = len(todo)
    many = "one thing" if n == 1 else f"{next((k for k in WORDS if WORDS[k] == n and k != 'dual'), n)} things"
    return "warn", f"It walks, with {many} to look at.", kept


INERTIA = "it rests on our rule for the inertia inside a servo, which no maker states: with twice as much, the hottest servo of one robot in our tests went from 27% to 50%"


def how_weak(res):
    """The strength of the servos in the changed worlds, in words."""
    low, high = (.77 * res["supply"]["strength"][0], res["supply"]["strength"][1]) if res.get("supply") else EXAM["strength"]        # as in `worlds`
    return f"{low:.0%} to {high:.0%}"


def figures(res):
    """The four figures of the sheet: [value, what it is, how it looks]."""
    D, up = res["disturbed"], res.get("supply")
    n, x = max(res["load"].items(), key=lambda kv: kv[1])
    out = [[f"{D['median_distance']:.2f} m", "in 10 seconds, typical with this battery", ""] if up else [f"{res['distance_10s']:.2f} m", "in 10 seconds", ""],
           [f"{D['walked']} of {D['worlds']}", "changed worlds", "hot" if D["walked"] < EXAM["half"] * D["worlds"] else ""],
           [f"{x:.0%}", f"hottest servo, {n}", "hot" if x > EXAM["warm"] else ""]]
    if up:
        lo, hi = (f"{v:.1f}" for v in up["volts"])
        out.append([f"{lo} V" if lo == hi else f"{lo} to {hi} V", ("from " if lo == hi else "bad to good ") + up["text"] + (f", at {up['amps']:.1f} A" if up.get("amps") else ""), "hot" if up.get("strength") and up["strength"][0] < .6 else ""])
    else:
        out.append(["Full volts", "no battery named", "mild"])
    return out


def build_view(robot):
    """For the view `Build`: the robot in the air with all servos in the middle, and for every joint what moves with it, around which axis, and in words."""
    m, d = robot.model, mujoco.MjData(robot.model)
    d.qpos[:] = robot.home
    d.qpos[robot.qadr] = middles(robot)
    linked(m, d.qpos)
    d.qpos[robot.fq:robot.fq + 2] = 0
    mujoco.mj_forward(m, d)
    solid = [g for g in range(m.ngeom) if m.geom_bodyid[g] and m.geom_rgba[g, 3]]
    low, big = min(lowest(m, d, g) for g in solid), drawn_size(robot)
    d.xpos[1:, 2] += .3 * big - low
    d.xanchor[:, 2] += .3 * big - low
    front = d.xmat[robot.root].reshape(3, 3)[:, 0]
    joints = []
    turn = lambda j: dict(axis=d.xaxis[j].round(5).tolist(), at=d.xanchor[j].round(5).tolist(), b=[b for b in range(1, m.nbody) if b == m.jnt_bodyid[j] or robot._under(m, b, m.jnt_bodyid[j])])
    for i, (j, (deg, says)) in enumerate(zip(robot.joint, joint_ways(robot))):
        joints.append(dict(n=robot.names[i], say=says, deg=deg, **turn(j)))
        a, b = math.degrees(middles(robot)[i]), math.degrees(robot.filed[i])
        if abs(a - b) > 3:
            joints[-1]["mid"] = f"Middle: {a:.0f} degrees, not {b:.0f} as in the {'file' if robot.posed else 'drawing'}"
        ways = {int(j): 1.0}                                 # the rods of a parallel link go along, each by its own share
        for a, b, c in coupled(m):
            if b in ways:
                ways[a] = ways[b] * float(c[1])
        if len(ways) > 1:                                    # the far ones first: then every axis is still where it is written
            joints[-1]["turns"] = [dict(turn(k), k=round(x, 4)) for k, x in sorted(ways.items(), key=lambda kv: -robot._depth(m, m.jnt_bodyid[kv[0]]))]
            joints[-1]["b"] = sorted({b for x in joints[-1]["turns"] for b in x["b"]})
    return dict(head="Screw the horns on like this", still=f"servo 0 to {robot.nu - 1}, in the order of the program",
                lead="Every servo stands in the middle of its travel" + (f": not {'the standing pose of the file' if robot.posed else 'the pose of the drawing'}" if horns(robot) else "")
                     + ". Then one after the other turns. Hold yours in the air: it should do the same.",
                pose=np.concatenate([d.xpos, d.xquat], 1).round(5).tolist(), joints=joints, front=round(math.atan2(front[1], front[0]), 5), mid=round(.3 * big + .45 * robot.height, 4))


def as_drawn(robot, other, states):
    """The states of `other` (the same robot with loose gears) as states of `robot`: the play goes into the joint it belongs to, and the time step becomes that of `robot`."""
    m, o, dt, do = robot.model, other.model, robot.model.opt.timestep, other.model.opt.timestep
    if m.nq == o.nq and abs(dt - do) < 1e-9:
        return states
    states = states[np.minimum(np.arange(int(round(len(states) * do / dt))) * dt / do, len(states) - 1).astype(int)]
    out = np.zeros((len(states), 1 + m.nq + m.nv))
    out[:, 0] = states[:, 0]
    has = {o.joint(k).name: o.jnt_qposadr[k] for k in range(o.njnt)}
    for j in range(m.njnt):
        name, a, w = m.joint(j).name, m.jnt_qposadr[j], len(m.joint(j).qpos0)
        b = other.fq if a == robot.fq else has[name]
        out[:, 1 + a:1 + a + w] = states[:, 1 + b:1 + b + w]
        if w == 1 and name + "_play" in has:
            out[:, 1 + a] += states[:, 1 + has[name + "_play"]]
    return out


def drawn_size(robot):
    """How large the robot looks (m): its longest side in the standing pose, with everything that is drawn. A tall one counts for more, because pictures are wide."""
    m, d = robot.model, mujoco.MjData(robot.model)
    d.qpos[:] = robot.home
    mujoco.mj_kinematics(m, d)
    P = np.array([d.geom_xpos[g] + d.geom_xmat[g].reshape(3, 3) @ (m.geom_aabb[g][:3] + m.geom_aabb[g][3:] * (2 * np.array(k) - 1))
                  for g in range(m.ngeom) if m.geom_bodyid[g] and m.geom_rgba[g, 3] for k in np.ndindex(2, 2, 2)])
    x, y, z = np.ptp(P, 0)
    return float(max(x, y, .6 * math.hypot(x, y) + .3 * z, 1.25 * z))


def leave_page(folder, robot, states, res, fall=None, live=None, video=True, ino=""):
    """What one opens and what one sends to a friend: robot.html and walk.mp4 (walk.gif without ffmpeg). -> dict(page, video)
    fall: None, or dict(states, seconds, sim_robot) of a typical failed world. live: what `live()` gives, to drive the robot in the page.
    ino: the program for the board, seen from the folder, if parts.md and it lie there too: then the page names the next step."""
    folder, dt = Path(folder), robot.model.opt.timestep
    folder.mkdir(parents=True, exist_ok=True)
    D, meshes, down = res["disturbed"], [], None
    tone, verdict, lead = in_words(res)
    if fall:
        after, end = float(fall["seconds"]), len(fall["states"]) * fall["sim_robot"].model.opt.timestep
        tape = as_drawn(robot, fall["sim_robot"], fall["states"])
        falls, bad = fall.get("fell", after < end - .1), D["worlds"] - D["walked"]
        tape = tape[:int((after + 2.2) / dt)] if falls else tape           # what comes later is only a robot on its side
        scale, frames = packed(fps_frames(robot, tape)[0])
        down = dict(frames=frames, scale=scale, at=round(after, 2) if falls else 0, label="A typical fall" if falls else "In a bad world", first=[f"{D['median_distance']:.2f} m", "in 10 seconds, typically"] if "median_distance" in D else None,
                    lead=f"With {'the volts this battery leaves, ' if (res.get('supply') or {}).get('strength', [1])[0] < .9 else ''}a slippery floor, weak servos or a nudge it fails in {bad} of {D['worlds']} worlds. "
                    + (f"Here it is down after {after:.1f} seconds." if falls else "Here it stays up, but hardly gets on."))
    lead += "".join(f" Counted with {a / KG_CM:.2g} kg cm for each {k}, as it was typed in; our table has {b / KG_CM:.2g}." for a, b, k in {given(s) for s in robot.servos.values()} - {None} if a > b)      # on top, where the verdict stands
    todo, build = res.get("problems", []), build_view(robot) if tone != "bad" else None          # nobody should build one that does not walk
    if build and ino:
        build["lead"] += f" The program is {ino}."
    sheet = dict(tone=tone, verdict=verdict, lead=lead, numbers=figures(res), fixes=todo, note=UNBUILT + " Next: test one servo, see parts.md." * bool(build and ino), mid=round(.6 * robot.height, 4), open="fall" if down and tone == "bad" else "walk", fall=down, build=build,
                 ask="How it was tested" if not todo else "What to fix" if tone == "bad" else "What to look at",
                 more=f"{weight_text(robot.mass)}, {servo_list(robot)}. A changed world has another floor, up to {EXAM['mass']:.0%} more or less weight in every part, servos at {how_weak(res)} "
                      f"of their strength, late commands, loose gears and a nudge, all at once. The hottest servo: how much of its strength it gives on average. More than a third is too much for long. {INERTIA[:1].upper()}{INERTIA[1:]}."
                      + (" The volts are those at the servos while it walks: first with a bad, nearly empty one of this supply, then with a good one. Every world has another one between the two." if res.get("supply") else ""))
    page, title = folder / "robot.html", shown(robot.name)
    write_viewer(page, [dict(scene_robot(robot, states, [], meshes), live=live)], title, "", drawn_size(robot), meshes, ground_geoms(robot.model), sheet)
    film = None
    for old in ("walk.mp4", "walk.gif") * (not video):       # it would show another walk
        (folder / old).unlink(missing_ok=True)
    if video:
        line = f"{res['distance_10s']:.2f} m in 10 s,  {D['walked']} of {D['worlds']} changed worlds,  {servo_list(robot)}"
        try:
            if tone == "bad" and down:                       # the film tells the same as the page
                b = max(0, int((fall["seconds"] - 4) / dt))
                a = int(max(3.5, 11 - (len(tape) - b) * dt) / dt)
                film = write_video(robot, states[:a], folder / "walk", title=title, line=[("In the ideal world", a), (f"With ordinary faults: it fails in {D['worlds'] - D['walked']} of {D['worlds']} worlds", None)], then=tape[b:b + int(7 / dt)])
            else:
                film = write_video(robot, states, folder / "walk", seconds=12, title=title, line=[(line, None)])
        except Exception as e:                               # no graphics on this machine: everything else still counts
            print(f"  no video: {e}", file=sys.stderr)
    return dict(page=page, video=film)


def ground_geoms(m):
    return [dict(s=m.geom_size[g].tolist(), p=m.geom_pos[g].tolist(), q=m.geom_quat[g].tolist(),
                 c=[round(float(v), 3) for v in m.geom_rgba[g, :3]])
            for g in range(m.ngeom) if m.geom(g).name.startswith("ground") and m.geom_type[g] == G.mjGEOM_BOX]


def dress(spec):
    """Light, sky and floor for pictures; no effect on physics."""
    v = spec.visual
    v.headlight.ambient, v.headlight.diffuse, v.headlight.specular = [.42] * 3, [.28] * 3, [.05] * 3
    v.rgba.haze, v.quality.shadowsize, v.quality.offsamples = [.914, .929, .945, 1], 8192, 8
    v.map.fogstart, v.map.fogend = 3, 12
    sky = spec.add_texture(name="sky", type=mujoco.mjtTexture.mjTEXTURE_SKYBOX, builtin=mujoco.mjtBuiltin.mjBUILTIN_GRADIENT,
                           width=64, height=384)
    sky.rgb1, sky.rgb2 = [.88, .905, .93], [.914, .929, .945]
    tex = spec.add_texture(name="grid", type=mujoco.mjtTexture.mjTEXTURE_2D, builtin=mujoco.mjtBuiltin.mjBUILTIN_CHECKER,
                           width=300, height=300, mark=mujoco.mjtMark.mjMARK_EDGE)
    tex.rgb1, tex.rgb2, tex.markrgb = [.985, .99, 1], [.955, .965, .98], [.80, .83, .87]
    mat = spec.add_material(name="grid", texrepeat=[4, 4], texuniform=True, reflectance=.03)
    mat.textures[mujoco.mjtTextureRole.mjTEXROLE_RGB] = "grid"
    for g in spec.worldbody.geoms:
        if g.name == "ground":
            g.material = "grid"
    # MuJoCo's own lights only cast a good shadow near the subject, so this one follows the robot
    spec.worldbody.add_light(name="sun", pos=[-1, -1.6, 3], dir=[.33, .52, -1], diffuse=[.62, .60, .56],
                             specular=[.15] * 3, castshadow=True, type=mujoco.mjtLightType.mjLIGHT_DIRECTIONAL)


def caption(size, title, line):
    """Name, one line of facts and what this is, as a transparent picture to lay over every frame. -> (rgb, alpha, first row, last row) of the two strips"""
    from PIL import Image, ImageDraw, ImageFont
    w, h = size
    im = Image.new("RGBA", size, (27, 31, 39, 0))
    draw = ImageDraw.Draw(im)

    def fit(text, px, room):
        while px > 9 and draw.textlength(text, font=ImageFont.load_default(px)) > room:
            px -= 1
        return ImageFont.load_default(px)

    x, room = .045 * w, .91 * w
    draw.text((x, .06 * h), title, font=fit(title, round(.078 * h), room), fill=(27, 31, 39, 255), stroke_width=max(0, round(h / 900)), stroke_fill=(27, 31, 39, 255))
    draw.text((x, .163 * h), line, font=fit(line, round(.036 * h), room), fill=(70, 78, 90, 255))
    draw.text((x, .925 * h), UNBUILT, font=ImageFont.load_default(max(9, round(.026 * h))), fill=(92, 100, 113, 255))
    a = np.asarray(im).astype(np.float32)
    return a[..., :3], a[..., 3:] / 255


NO_GRAPHICS = []            # why this computer cannot draw. A second try in the same process may end it for good: MuJoCo aborts


def canvas(m, height, width):
    """Something to draw on. Servers and containers with Linux often have no graphics library: then say so, and how to get one."""
    if not NO_GRAPHICS:
        try:
            return mujoco.Renderer(m, height, width)
        except Exception as e:
            why = str(e).strip().split("\n")[0].split(". ")[0][:200]
            NO_GRAPHICS.append("this computer cannot draw" + (". On Debian and Ubuntu this helps: sudo apt-get install libegl1 libgl1-mesa-dri" if sys.platform.startswith("linux") else "") + f" ({why})")
    raise NoGraphics(NO_GRAPHICS[0])


def write_video(robot, states, path, fps=30, size=(1280, 720), seconds=None, title=None, line=(), then=None):
    """mp4 when ffmpeg is there, GIF otherwise. title, line: words in the picture; line is a list of (text, up to which state). then: a second scene."""
    m, d = robot.model, mujoco.MjData(robot.model)
    dt = m.opt.timestep
    cut = len(states) if then is not None else 1e18
    if then is not None:
        states = np.concatenate([states, then])
    n = int(min(len(states) * dt, seconds or 1e9) * fps)
    ff = shutil.which("ffmpeg")
    if not ff:
        size, fps = (480, 270), 20
        n = int(min(len(states) * dt, 6) * fps)
    ren = canvas(m, size[1], size[0])
    cam = mujoco.MjvCamera()
    cam.distance, cam.elevation = 2.7 * robot.size, -14
    look, words = None, []
    cam.distance = 2.4 * drawn_size(robot) if title else cam.distance
    for text, until in line if title else ():
        words.append((caption(size, title, text), until if until else 1e18))
    pipe, frames = None, []
    if ff:
        path = Path(path).with_suffix(".mp4")
        pipe = subprocess.Popen([ff, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size[0]}x{size[1]}",
                                 "-r", str(fps), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart",
                                 str(path)], stdin=subprocess.PIPE)
    sun = m.light("sun").id if any(m.light(i).name == "sun" for i in range(m.nlight)) else None
    for k in range(n):
        d.qpos[:] = states[min(len(states) - 1, int(k / fps / dt)), 1:1 + m.nq]
        if sun is not None:
            m.light_pos[sun, :2] = d.qpos[robot.fq:robot.fq + 2] + [-1, -1.6]
        mujoco.mj_forward(m, d)
        p = d.xpos[robot.root].copy()
        p[2] = robot.height * .6 if title else p[2] * .8          # a fall goes down in the picture, the camera does not go with it
        at = int(k / fps / dt)
        look = p if look is None or at >= cut > at - 1 / fps / dt else look + (p - look) * .12
        cam.lookat[:] = look
        cam.azimuth = 128 + 14 * math.sin(2 * math.pi * k / max(n, 1))
        ren.update_scene(d, cam)
        im = ren.render()
        if words:
            (rgb, a), _ = next(x for x in words if at < x[1])
            im = (im * (1 - a) + rgb * a).astype(np.uint8)
        if pipe:
            pipe.stdin.write(im.tobytes())
        else:
            from PIL import Image
            frames.append(Image.fromarray(im))
    if pipe:
        pipe.stdin.close()
        if pipe.wait():
            raise Problem("ffmpeg could not write the video")
    else:
        path = Path(path).with_suffix(".gif")
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=1000 // fps, loop=0)
    ren.close()
    return path


def snapshot(robot, path, q=None):
    """The robot from four sides, so that whoever drew it can see it."""
    from PIL import Image, ImageDraw
    m, d = robot.model, mujoco.MjData(robot.model)
    d.qpos[:] = robot.home if q is None else q
    mujoco.mj_forward(m, d)
    ren = canvas(m, 420, 560)
    ims = []
    for name, az, el in (("three-quarter", 135, -20), ("side (it goes right)", 90, -5), ("front (comes at you)", 180, -5), ("top (it goes up)", 0, -89)):
        cam = mujoco.MjvCamera()
        cam.distance, cam.azimuth, cam.elevation = 2.5 * robot.size, az, el
        cam.lookat[:] = d.xpos[robot.root] * [1, 1, .6]
        ren.update_scene(d, cam)
        im = Image.fromarray(ren.render())
        ImageDraw.Draw(im).text((12, 10), name, fill=(30, 34, 42), font_size=20)
        ims.append(im)
    out = Image.new("RGB", (1120, 840))
    for i, im in enumerate(ims):
        out.paste(im, (560 * (i % 2), 420 * (i // 2)))
    out.save(path)
    ren.close()


# ------------------------------------------------------------------ is it any good

class Own:
    """A gait of this tool, as the exam wants it: something that can run n copies in a Sim."""
    stops, needs, lead, over = True, None, 0, None

    def __init__(self, gait):
        self.gait = gait
        self.turns = bool(steers(gait) and gait["drive"]["turn"])

    def run(self, sim, n, seconds, stick=None, **kw):
        D = steers(self.gait)["waves"] if steers(self.gait) else np.zeros((3, 5, sim.r.nu))
        G_ = as_batch(dict(self.gait, D=D) if stick is not None else {k: v for k, v in self.gait.items() if k != "D"}, n)
        return sim.run(G_, seconds, drive=None if stick is None else commands(stick, len(stick)), **kw)

    def rest(self, robot, sim):
        return robot.home[robot.qadr]


COMMANDS = ("forward", "side", "turn", "go")
LOOK = 30.0                 # s: so far we look for the walk of a controller that has its own clock
WALK = 8.0                  # s: shorter walks cannot be examined


PATIENCE = 20.0             # s for one answer of somebody's act()


class Mumble(io.TextIOBase):
    """Where the print() of somebody's controller goes: the exam asks it 250,000 times. The first lines to stderr, the rest nowhere."""
    said = 0

    def write(self, text):
        if self.said < 10:
            self.said += text.count("\n")
            sys.stderr.write(text + ("  (your controller prints more; the exam leaves that out)\n" if self.said >= 10 else ""))
        return len(text)


class Outside:
    """Somebody else's controller.py: act(t), act(t, qpos, qvel) or act(t, qpos, qvel, forward=1, turn=0), or a Controller class like the one this tool writes. It returns the
    joint targets in radians, as {joint: angle} or as a list in the order of the motors in the file. Without `forward` it keeps its own clock: it stands, walks and stops when it wants.
    Every world gets its own fresh copy, because such files like to keep their state in globals."""

    def __init__(self, path, robot):
        self.path, self.robot, self.mumble, self.since, self.late = Path(path), robot, Mumble(), None, False
        if threading.current_thread() is threading.main_thread():
            if signal.getsignal(signal.SIGINT) == signal.SIG_IGN:            # started with & in a script: then nothing could interrupt somebody's endless loop
                signal.signal(signal.SIGINT, signal.default_int_handler)
            threading.Thread(target=self.watch, args=(weakref.ref(self),), daemon=True).start()
        try:
            self.code = compile(self.path.read_text(encoding="utf-8"), str(path), "exec")
        except (OSError, SyntaxError, UnicodeDecodeError, ValueError) as e:
            raise Problem(f"{path}: cannot read it: {e}")
        m = self.model = robot.facts["probe"] if robot.facts else robot.model
        drives = [a for a in range(m.nu) if m.actuator_trntype[a] == mujoco.mjtTrn.mjTRN_JOINT]
        self.order = [m.joint(m.actuator_trnid[a, 0]).name for a in drives] or list(robot.names)
        if sorted(self.order) != sorted(robot.names):
            raise Problem(f"{robot.name}: the exam needs one motor per joint; the file drives {self.order}, but {robot.names} were understood")
        self.pick = [self.order.index(n) for n in robot.names]
        self.called = {m.actuator(a).name: m.joint(m.actuator_trnid[a, 0]).name for a in drives if m.actuator(a).name} | {n: n for n in robot.names}      # a dict may name joints or motors
        act, self.own = self.fresh()
        try:
            P = inspect.signature(act).parameters
        except (TypeError, ValueError) as e:
            raise Problem(f"{self.path}: cannot see what act() takes: {e}")
        plain_ = [p for p in P.values() if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD) and p.name not in COMMANDS]
        self.own = self.own or bool(plain_) and plain_[0].name in ("model", "m")                      # act(model, data)
        need = [p.name for p in plain_[2 if self.own else 3:] if p.default is p.empty] + [p.name for p in P.values() if p.kind is p.KEYWORD_ONLY and p.default is p.empty and p.name not in COMMANDS]
        if need:
            raise Problem(f"{self.path}: act() also wants {', '.join(need)}. The exam can give it t, qpos, qvel, forward, side and turn")
        self.args = 3 if any(p.kind is p.VAR_POSITIONAL for p in P.values()) else min(3, len(plain_))
        self.takes = {n for n in COMMANDS if n in P}
        if any(p.kind is p.VAR_KEYWORD for p in P.values()):
            self.takes |= {n for n in COMMANDS[:3] if n not in P and self.listens(n)}
        self.stops, self.turns = "forward" in self.takes, "turn" in self.takes
        self.needs = None
        self.lead, self.over, self.still = self.clock()

    @staticmethod
    def watch(me):
        """Runs beside the exam: a loop without an end in somebody's file is interrupted and named."""
        while (x := me()) is not None:
            if x.since and time.monotonic() - x.since > PATIENCE:
                x.since, x.late = None, True
                signal.pthread_kill(threading.main_thread().ident, signal.SIGINT) if hasattr(signal, "pthread_kill") else signal.raise_signal(signal.SIGINT)       # Windows: this one also ends a time.sleep
            del x
            time.sleep(.25)

    @contextlib.contextmanager
    def theirs(self, doing):
        """Around every call of somebody's code."""
        was, sys.stdout, self.since = sys.stdout, self.mumble, time.monotonic()
        try:
            yield
        except KeyboardInterrupt:
            if not self.late:
                raise
            raise Problem(f"{self.path}: {doing} did not come back within {PATIENCE:.0f} s. Is there a loop without an end, a sleep, or does it wait for a port? act() has to answer at once, 50 times a second")
        finally:
            sys.stdout, self.since = was, None

    def fresh(self):
        mod = types.ModuleType("itwalks_controller")
        mod.__file__ = str(self.path)
        sys.modules[mod.__name__] = mod
        here = str(self.path.resolve().parent)
        for k in [k for k, x in sys.modules.items() if str(getattr(x, "__file__", None) or "").startswith(here + os.sep)]:      # its helper files start afresh too
            del sys.modules[k]
        sys.path.insert(0, str(self.path.resolve().parent))
        try:
            with self.theirs("loading it"):
                exec(self.code, mod.__dict__)
                if callable(getattr(mod, "act", None)):
                    return mod.act, False
                if hasattr(mod, "Controller"):
                    return mod.Controller(self.model).act, True
        except Problem:
            raise
        except (Exception, SystemExit) as e:
            raise Problem(f"{self.path}: does not load: {type(e).__name__}: {e}")
        finally:
            sys.path.pop(0)
        raise Problem(f"{self.path}: needs a function act(t, qpos, qvel, forward=1, turn=0) that returns the joint targets in radians: {{joint: angle}}, or a list with one number per motor")

    def ask(self, act, t, q, v, say):
        """One call of somebody's act(), whatever it takes and whatever it returns -> targets in the order of robot.names."""
        r = self.robot
        try:
            with self.theirs("act()"):
                u = act(self.model, types.SimpleNamespace(qpos=q, qvel=v, time=t), **say) if self.own else act(*(t, q, v)[:self.args], **say)
        except Problem:
            raise
        except (Exception, SystemExit) as e:
            raise Problem(f"{self.path}: act() stopped at t = {t:.2f} s: {type(e).__name__}: {e}")
        if isinstance(u, dict):
            got = {self.called.get(k, k): x for k, x in u.items()}
            if set(got) != set(r.names):
                gone, more = [n for n in r.names if n not in got], [str(k) for k in got if k not in r.names]
                raise Problem(f"{self.path}: act() must return an angle for every joint. " + (f"Missing: {', '.join(gone)}. " if gone else "") + (f"Not in the robot: {', '.join(more)}." if more else ""))
            u, sort = [got[n] for n in r.names], None
        else:
            sort = self.pick
        try:
            u = np.asarray(u, float).ravel()
        except (TypeError, ValueError) as e:
            raise Problem(f"{self.path}: act() must return {r.nu} finite numbers, or a dict {{joint: angle}}: {e}")
        if len(u) != r.nu or not np.isfinite(u).all():
            raise Problem(f"{self.path}: act() must return {r.nu} finite numbers, got {len(u)}: {u[:4]}...")
        if np.abs(u).max() > 7:
            raise Problem(f"{self.path}: act() returned {u[np.abs(u).argmax()]:.0f} at t = {t:.2f} s. The targets are angles in radians, not degrees")
        return u if sort is None else u[sort]

    def shared(self):
        """Joints of the file that are in the robot: a ball that lay beside it is not."""
        there = {self.robot.model.joint(j).name for j in range(self.robot.model.njnt)}
        return [j for j in range(self.model.njnt) if self.model.joint(j).name in there]

    def standing(self, seconds, **say):
        """What it commands if nothing ever moves: steps x joints."""
        m, act = self.model, self.fresh()[0]
        d = mujoco.MjData(m)
        for j in self.shared():
            k = self.robot.model.joint(m.joint(j).name)
            d.qpos[m.jnt_qposadr[j]:m.jnt_qposadr[j] + len(k.qpos0)] = self.robot.home[k.qposadr[0]:k.qposadr[0] + len(k.qpos0)]
        return np.array([self.ask(act, k * CTRL_DT, d.qpos.copy(), np.zeros(m.nv), say) for k in range(int(seconds / CTRL_DT))])

    def listens(self, name):
        """act(*args, **more) says nothing about what it takes. Does it change its mind when it is told something else?"""
        try:
            return bool(np.abs(self.standing(2, **{name: 1.0}) - self.standing(2, **{name: 0.0})).max() > .005)
        except Problem:
            return False

    def clock(self):
        """When does it begin to walk by itself, when does it stop, and how does it stand before? (steps, steps or None, pose or None). Found by asking it 30 s long."""
        U, w = self.standing(LOOK, **{k: float(k in ("forward", "go")) for k in self.takes}), 30
        busy = np.ptp(np.lib.stride_tricks.sliding_window_view(U, w, 0), axis=2).max(1) > .02            # does it move within the next 0.6 s?
        if not busy.any():
            return 0, None, None
        edge = np.flatnonzero(np.diff(np.concatenate([[0], busy, [0]])))
        a, b = max(zip(edge[::2], edge[1::2]), key=lambda x: x[1] - x[0])                               # the longest time without a rest
        lead = int(a + (np.abs(U[a:a + w + 1] - U[a]).max(1) > .002).argmax()) - 1                       # the last step before anything moves
        lead, over = lead if lead >= 5 else 0, None if b == len(busy) else int(b)
        if self.stops:
            return lead, None, U[lead] if lead else None
        if over is not None and (over - lead) * CTRL_DT < WALK:
            raise Problem(f"{self.path}: by its own clock it walks for only {(over - lead) * CTRL_DT:.1f} s. The exam needs {EXAM['seconds']:.0f} s: let it walk on, or give act() a `forward` that starts and stops it")
        return lead, over, U[lead] if lead else U[-1] if over else None

    def policy(self, r, n, stick=None, noise=0., rng=None, lead=0):
        """What Sim.run calls. The controller gets the layout of its own file, tilt and rates with noise, and no position: nothing on board measures it."""
        m0, acts = self.model, [self.fresh()[0] for _ in range(n)]
        maps = []
        for j in self.shared():
            k = r.model.joint(m0.joint(j).name)
            maps.append((m0.jnt_qposadr[j], k.qposadr[0], len(k.qpos0), m0.jnt_dofadr[j], k.dofadr[0], 6 if len(k.qpos0) == 7 else 1))
        free = next(x for x in maps if x[2] == 7)
        start, out = {}, np.tile(self.robot.home[self.robot.qadr], (n, 1))

        def call(k, qpos, qvel, alive):
            Q, V = np.zeros((n, m0.nq)), np.zeros((n, m0.nv))
            for a, b, w, e, g, v in maps:
                Q[:, a:a + w], V[:, e:e + v] = qpos[:, b:b + w], qvel[:, g:g + v]
            here = start.setdefault("at", Q[:, free[0]:free[0] + 3].copy())
            Q[:, free[0]:free[0] + 3], V[:, free[3]:free[3] + 3] = here, 0
            if noise:
                q = Q[:, free[0] + 3:free[0] + 7]
                q += .5 * np.stack([-(q[:, 1:] * (e := rng.normal(0, noise, (n, 3)))).sum(1), *(q[:, :1] * e + np.cross(q[:, 1:], e)).T], 1)     # turned by e
                q /= np.linalg.norm(q, axis=1, keepdims=True)
                V[:, free[3] + 3:free[3] + 6] += rng.normal(0, 5 * noise, (n, 3))
            for i in np.flatnonzero(alive):                         # one that has fallen keeps its last command
                f, s, t, go = (1, 0, 0, 1) if stick is None else stick[min(max(0, k - lead), len(stick) - 1)][i]
                say = dict(forward=f * go, side=s * go, turn=t * go, go=go)
                out[i] = self.ask(acts[i], k * CTRL_DT, Q[i], V[i], {a: float(b) for a, b in say.items() if a in self.takes})
            return out.copy()
        call.n = n
        return call

    def run(self, sim, n, seconds, stick=None, **kw):
        return sim.run(None, seconds, policy=self.policy(sim.r, n, stick, kw.get("noise", 0), kw.get("rng"), self.lead), lead=self.lead, **kw)

    def rest(self, robot, sim):
        """The pose it takes when it is told to do nothing, or in which it stands before it walks; the file's own pose if it never comes to rest."""
        if not self.stops:
            return robot.home[robot.qadr] if self.still is None else np.clip(self.still, *robot.range.T)
        U = sim.run(None, 3.0, policy=self.policy(robot, 1, np.zeros((1, 1, 4))), record=True, low=-1)["ctrl"][0]
        still = len(U) == 150 and np.ptp(U[-40:], axis=0).max() < .035
        return U[-1] if still else robot.home[robot.qadr]

    def senses(self, states):
        """Show it the same walk three times: as it was, with frozen joint angles, with a frozen motion sensor. What changes its mind? states: from its first step."""
        r = self.robot
        p, nq, nv = self.policy(r, 3), r.model.nq, r.model.nv
        first, diff = None, np.zeros(2)
        for k, x in enumerate(states[3::4][:250 + self.lead]):
            Q, V = np.tile(x[1:1 + nq], (3, 1)), np.tile(x[1 + nq:1 + nq + nv], (3, 1))
            first = (Q.copy(), V.copy()) if first is None else first
            Q[1, r.qadr], V[1, r.dadr] = first[0][1, r.qadr], 0
            Q[2, r.fq + 3:r.fq + 7], V[2, r.fv + 3:r.fv + 6] = first[0][2, r.fq + 3:r.fq + 7], 0
            u = p(k, Q, V, np.ones(3, bool))
            diff = np.maximum(diff, np.abs(u[1:] - u[0]).max(1))
        self.needs = dict(joint_angles=bool(diff[0] > .005), motion_sensor=bool(diff[1] > .005))


def walker_for(gait):
    return Own(gait) if isinstance(gait, dict) else gait


def hard_floor(m):
    """The search walks on MuJoCo's default floor, which gives way over 20 ms, with friction as a pyramid. Here it is 10 ms, four times as stiff, and friction is round."""
    m.opt.cone, m.opt.impratio, m.geom_solref[:] = mujoco.mjtCone.mjCONE_ELLIPTIC, 5, [.01, 1]


def hard(walker, sim, n, rng, strength=None, models=None, stick=None, seconds=None, **kw):
    """n worlds with everything wrong at once: friction, weight, weak motors, soft or stiff servos, delay, loose gears (in the model of `sim`), a nudge, noise, a crooked start."""
    E, r = EXAM, sim.r
    st = np.tile(r.start_state(), (n, 1))
    st[:, 1 + r.qadr] += rng.normal(0, E["tilt"], (n, r.nu))
    linked(r.model, st[:, 1:1 + r.model.nq])
    if str(r.terrain).startswith("bumps"):
        st[:, 1 + r.fq] += rng.uniform(-4, -2, n)
        st[:, 2 + r.fq] += rng.uniform(-1, 1, n)
        st[:, 3 + r.fq] += EXAM["bump"]
    begin = rng.integers(*(int(t / CTRL_DT) for t in E["nudge_time"]), n)
    a, k, push = rng.uniform(0, 2 * np.pi, n), int(round(E["nudge_lasts"] / CTRL_DT)), {}
    for i in range(n):
        for j in range(k):
            push.setdefault(int(begin[i]) + j, np.zeros((n, 2)))[i] = E["nudge"] / k * np.array([math.cos(a[i]), math.sin(a[i])])
    W, stiff = models or worlds(r, n, rng, 1.0, strength), 8 / rng.uniform(*E["stiff"], n)
    for m, k in zip(W, stiff):                                      # the search has 8 degrees
        m.actuator_gainprm[:, 0] *= k
        m.actuator_biasprm[:, 1] *= k
        hard_floor(m)
    M = walker.run(sim, n, seconds or E["seconds"], stick, models=W, starts=st, latency=np.arange(n) % E["delay"], push=push, noise=E["noise"], rng=rng, stiff=stiff, **kw)
    # `own`: share of what this very servo can do. `load`: share of what the label says. A servo that is weak because it is warm or the battery
    # is low needs the same current for the same torque, so the label counts for heat; a bad copy needs more, so there its own share counts.
    M["own"] = M["torque_rms"] / r.full
    M["load"] = M["own"] * np.array([m.actuator_forcerange[:, 1] for m in W]) / r.stall
    M["calm"] = M["seconds"] >= begin * CTRL_DT - 1e-6
    return M


def walked(M, speed, height, seconds=None, begins=0.0):
    """Up at the end, and a third of the way it goes in the ideal world. begins: where the ground begins that it has to master."""
    return ~M["fell"] & (M["distance"] > max(.3 * speed * (seconds or EXAM["seconds"]), .25 * height, begins))


def stop_and_go(walker, sim, speed, rng):
    """Walk, stand, walk on, and if it can steer: left, stand, right. The least anybody will do with it."""
    n, ahead, still = EXAM["few"], (1, 0, 0, 1), (0, 0, 0, 0)
    plan = [(ahead, 4.0), (still, 2.5), (ahead, 4.0)] + [((0, 0, 1, 1), 2.5), (still, 1.0), ((0, 0, -1, 1), 2.5)] * walker.turns
    late, ends = rng.integers(0, 50, n), np.cumsum([int(t / CTRL_DT) for _, t in plan])
    stick = np.array([[plan[min(int(np.searchsorted(ends, k - late[i], "right")), len(plan) - 1)][0] for i in range(n)] for k in range(ends[-1] + 50)], float)
    M = hard(walker, sim, n, rng, stick=stick, seconds=len(stick) * CTRL_DT, path=True)
    at = lambda e, back=0: M["path"][np.arange(n), e + late - back - 1]              # x, y, height, heading, up at the end of a part
    fell, when = M["fell"], np.array([np.searchsorted(ends, t / CTRL_DT - late[i] + 1e-6, "right") for i, t in enumerate(M["seconds"])])
    creep = np.hypot(*(at(ends[1]) - at(ends[1], 50))[:, :2].T)                       # m/s, in the last second of standing
    again = (at(ends[2]) - at(ends[1]))[:, 0] > .3 * speed * 3                        # it may take a second to get going
    up = ~fell
    out = dict(worlds=n, upright=int(up.sum()), again=int((again & up).sum()), creep=float(np.median(creep[up])) if up.any() else 0.0, turn_rate=None,
               fell_when={w: int((fell & np.isin(when, k)).sum()) for w, k in (("walking", (0,)), ("stopping", (1,)), ("starting", (2,)), ("turning", (3, 4, 5, 6)))})
    if walker.turns:
        left, right = (np.degrees((at(ends[k]) - at(ends[k], 100))[up, 3]) / 2 for k in (3, 5))
        out["turn_rate"] = float(min(np.median(left), np.median(-right))) if up.any() else 0.0
    return out


def stop_by_itself(walker, sim, rng):
    """A controller with its own clock walks until it stops by itself, and 2.5 s longer. How many of those that came so far are still up then?"""
    n, walks = EXAM["few"], (walker.over - walker.lead) * CTRL_DT
    M = hard(walker, sim, n, rng, seconds=walks + 2.5)
    came = M["seconds"] >= walks - 1e-6
    return dict(at=round(walker.over * CTRL_DT, 1), worlds=n, came=int(came.sum()), upright=int((~M["fell"]).sum()))


# ---- the battery, and parts that are drawn into each other

def feeding(robot, supply, amps):
    """What the walk itself does to its supply. supply: as somebody typed it. amps: what all servos ask for together while it walks at full volts.
    Returns what `evaluate` calls out["supply"], and what each servo has left of its strength: [with a poor copy of this supply, with a good one], one number per joint.
    Volts and amps come from `under_load`, the strength at these volts from `strength_at`, and nothing counts as more than the table says."""
    text, sup = supply_asked(supply)
    S = [robot.servos[n] for n in robot.names]
    if robot.amps is None or not all(s.get("volts") for s in S):
        raise Problem("--power needs to know the servos: with --keep-servo nobody knows their volts and amps")
    loose = next((s for s in S if "volts" in s.get("guessed", "")), None)
    if loose:
        raise Problem(f"--power also needs the volts at which the {loose['name']} has its strength: add them to its numbers, like \"20 kg cm, 11.1 rad/s, 68 g, 12 V\"")
    kinds = {s["name"]: s for s in S}
    names = [s["name"] for s in S]
    main = kinds[max(kinds, key=names.count)]
    # several kinds on one supply: as so many of the most common one that ask for the same amps per volt; the weakest skin sets the limit
    each = sum(stall_amps(s)[0] / s["volts"] for s in S) * main["volts"] / robot.nu
    one = main if len(kinds) == 1 else dict(main, amps=each, listed=1e-9, volts_max=min(volts_limit(s)["volts"] for s in kinds.values()))
    u = under_load(sup, one, robot.nu, amps)
    volts, limit = u["range"]["volts"], volts_limit(one)
    # nobody knows well what a servo draws just to turn, and `amps` counts the middle. As in power_check a supply only fails if the lower end is too much for it too
    stalled, idle = float(robot.amps.sum()), np.array([idle_share(s) for s in S]).T @ robot.amps / robot.amps.sum()
    least = stalled * (idle[0] + (1 - idle[0]) * max(0.0, amps / stalled - idle.mean()) / (1 - idle.mean()))
    low = under_load(sup, one, robot.nu, least)
    sure, at_least = low["shuts_down"], np.array([[strength_at(s, v) for s in S] for v in low["range"]["volts"]]).min(1)      # the weakest servo, with a poor and with a good one
    fed = np.array([[min(1.0, strength_at(s, v)) for s in S] for v in volts])
    share = [round(float(x), 2) for x in fed.mean(1)]
    gives_up = [x for x in u["says"] if "switches off" in x]
    # what `limits` calls "do not connect this", and a supply on which the servos do not even start: no walk makes up for it
    check = power_check(sup, one, robot.nu, dict(stand=least, walk=[least, amps], peak=[least, amps]))
    fails = check["dangers"] + (gives_up if sure else []) + ([f"Too few volts: {volts[1]:.1f} V at the servos, even with a good and full one of this supply, is {share[1]:.0%} of their strength. Below half a servo counts as off, because the chip inside stops."]
                                                             if at_least[1] < OFF and not sure else [])
    if fails:
        fails[0] += " " + (check["fix"] or ["Name a stronger supply."])[0]
    high = [x for x in u["says"] if "Its limit is" in x and limit["basis"] != "estimate"]                 # a little above a limit that we only guess is no news
    warn, unsure = high, sup["unsure"] + ([] if sure else [x.replace("They ask for", "Perhaps they ask for") + f" It may also be only {amp(least)} A: measure it." for x in gives_up])
    if at_least[0] >= OFF:                                 # whether they switch off rests on the upper end of our guess: count it as weak, not as off
        fed = np.maximum(fed, OFF)
    elif not fails:
        warn = warn + [f"With a poor or nearly empty one of this supply the servos switch off: it leaves {low['range']['volts'][0]:.1f} V, {at_least[0]:.0%} of the strength, and below half a servo counts as off, because the chip inside stops. Take a stronger one."]
    span = lambda a, b, unit: f"{a:.0f}{unit}" if round(a) == round(b) else f"{a:.0f} to {b:.0f}{unit}"
    says = f"{volts[0]:.1f} to {volts[1]:.1f} V at {round(amps, 2):.1f} A on average while it walks: {span(100 * share[0], 100 * share[1], '%')} of the strength ({sup['read']})"
    return dict(text=text, read=sup["read"], volts=volts, amps=round(amps, 2), strength=share, gives_up=sure, limit=u["limit"], fails=fails, warn=warn, unsure=unsure, says=says), fed


def drawn_into(robot, poses):
    """Which parts of different legs, or of a leg and the trunk, are drawn into each other in one of these poses (qpos), and how deep (m)? The worst pair first.
    Every part that a viewer shows counts, also one that touches nothing in the simulation; a pure collision shape (group 3 and up) does not. Parts that meet at a joint are left
    alone, and so are drawn meshes: MuJoCo measures them as if a cloth were pulled around them."""
    m, d = robot.model, mujoco.MjData(robot.model)
    weld = lambda b: int(m.body_weldid[b])
    up = lambda b: weld(m.body_parentid[b])
    simple = [int(x) for x in (G.mjGEOM_SPHERE, G.mjGEOM_CAPSULE, G.mjGEOM_ELLIPSOID, G.mjGEOM_CYLINDER, G.mjGEOM_BOX)]
    mine = [g for g in range(m.ngeom) if m.body_rootid[m.geom_bodyid[g]] == m.body_rootid[robot.root] and m.geom_type[g] in simple and m.geom_group[g] < 3 and m.geom_rgba[g, 3] > 0]
    at = {g: weld(m.geom_bodyid[g]) for g in mine}

    def limb(b):
        """The first part of its leg, seen from the trunk. 0: it is the trunk."""
        while b and up(b) != weld(robot.root):
            b = up(b)
        return b if b != weld(robot.root) else 0
    leg = {b: 0 if b == weld(robot.root) else limb(b) for b in set(at.values())}
    for a, b in [(m.jnt_bodyid[x], m.jnt_bodyid[y]) for x, y, _ in coupled(m)] + [(m.eq_obj1id[e], m.eq_obj2id[e]) for e in range(m.neq) if m.eq_type[e] != mujoco.mjtEq.mjEQ_JOINT and m.eq_objtype[e] == mujoco.mjtObj.mjOBJ_BODY]:
        a, b = limb(weld(a)), limb(weld(b))                  # rods of one linkage are one leg: they meet at pins
        leg.update({k: b for k, x in leg.items() if a and b and x == a})
    d.qpos[:] = robot.home
    mujoco.mj_forward(m, d)
    hinge = {b: d.xanchor[m.body_jntadr[b]].copy() for b in set(at.values()) | set(map(up, at.values())) if m.body_jntnum[b]}

    def meets(b):
        """The part that this one hangs on. Where several joints sit in one place, as in a hip that turns two ways, all of them are one joint."""
        p = up(b)
        while p and up(p) and b in hinge and p in hinge and p != weld(robot.root) and np.linalg.norm(hinge[p] - hinge[b]) < .005:
            p = up(p)
        return p
    P = np.array([(a, b) for i, a in enumerate(mine) for b in mine[i + 1:] if leg[at[a]] != leg[at[b]] and at[a] not in (up(at[b]), meets(at[b])) and at[b] not in (up(at[a]), meets(at[a]))], int).reshape(-1, 2)
    worst = {}
    for k, q in enumerate(poses):
        d.qpos[:] = q
        mujoco.mj_kinematics(m, d)
        near = np.linalg.norm(d.geom_xpos[P[:, 0]] - d.geom_xpos[P[:, 1]], axis=1) < m.geom_rbound[P[:, 0]] + m.geom_rbound[P[:, 1]]
        for a, b in P[near]:
            deep = -mujoco.mj_geomDistance(m, d, int(a), int(b), .001, None)
            pair = tuple(sorted((at[a], at[b])))
            if deep > max(0, worst.get(pair, (0,))[0]):
                worst[pair] = (float(deep), int(a), int(b), k)
    called = lambda g: m.geom(g).name if m.geom(g).name and not m.geom(g).name.startswith("unnamed") else ""
    part = lambda g: m.body(m.geom_bodyid[g]).name + (f" ({called(g)})" if called(g) and called(g) != m.body(m.geom_bodyid[g]).name else "")
    return [dict(parts=[harmless(part(a), 80), harmless(part(b), 80)], depth=round(x, 4), standing=k == 0) for x, a, b, k in sorted(worst.values(), reverse=True) if x > EXAM["clash"]]


def drawn_into_says(found):
    x = found[0]
    return (f"{x['parts'][0]} and {x['parts'][1]} are {x['depth'] * 1000:.0f} mm inside each other {'as it stands' if x['standing'] else 'while it walks'}"
            + (f", and {len(found) - 1} more pair{'s' if len(found) > 2 else ''} of parts" if len(found) > 1 else "") + ". Move them apart before you print")


def typical_fall(robot, walker, sim, n, rng, H, ok):
    """The same worlds once more, to keep one that failed: of those that fell, the one in the middle. rng: as it was before they were drawn."""
    fell = np.flatnonzero(H["fell"])
    i = int(fell[np.argsort(H["seconds"][fell], kind="stable")[len(fell) // 2]]) if len(fell) else int(np.argmin(np.where(ok, np.inf, H["distance"])))
    S = hard(walker, sim, n, rng, record=[i])["states"][0]
    per, end = 4, H["seconds"][i] + 1.5                                    # states per step; and it may lie there for a moment
    return dict(states=S[walker.lead * per:int(walker.lead + end / CTRL_DT) * per], seconds=round(float(H["seconds"][i]), 2), fell=bool(len(fell)), sim_robot=sim.r)


def fold(robot, pose):
    """From standing down until the trunk lies on the floor, feet staying under their places as well as the legs allow.
    Returns the joint poses on the way (first: standing), and whether the trunk got there."""
    m, d, q = robot.model, mujoco.MjData(robot.model), robot.home.copy()
    d.qpos[:] = linked(m, q)
    mujoco.mj_forward(m, d)
    local = [d.xmat[b].reshape(3, 3).T @ (p - d.xpos[b]) for b, p, _ in robot.feet]
    q[robot.qadr] = pose
    where = lambda i: d.xpos[robot.feet[i][0]] + d.xmat[robot.feet[i][0]].reshape(3, 3) @ local[i]
    d.qpos[:] = linked(m, q)
    mujoco.mj_forward(m, d)
    P0 = np.array([where(i) for i in range(len(robot.feet))])
    trunk = [g for g in range(m.ngeom) if m.geom_bodyid[g] == robot.root]
    trunk = [g for g in trunk if g in robot.solid] or trunk
    floor = min(lowest(m, d, g) for g in robot.solid)
    drop = min(lowest(m, d, g) for g in trunk) - floor
    moves = np.array([np.abs(J).max(0) > 1e-6 for J in robot.jac])
    moves &= moves.sum(0) == 1                                      # a joint in the spine moves several feet: leave it alone
    poses, n = [q[robot.qadr].copy()], 24
    for step in range(1, n + 1 if drop > .002 else 1):
        for i, (b, _, _) in enumerate(robot.feet):
            for _ in range(20):
                d.qpos[:] = linked(m, q)
                mujoco.mj_kinematics(m, d)
                mujoco.mj_comPos(m, d)
                p = where(i)
                e = P0[i] + [0, 0, drop * step / n] - p
                if np.abs(e).max() < 1e-4:
                    break
                J = np.zeros((3, m.nv))
                mujoco.mj_jac(m, d, J, None, p, b)
                J = chained(m, J, q)[:, robot.dadr] * moves[i]
                up = J[2] / (J[2] @ J[2] + 1e-6)                    # height first, then sideways with what freedom is left
                rest = J[:2] @ (np.eye(robot.nu) - np.outer(up, J[2]))
                dq = up * e[2]
                dq = dq + (np.eye(robot.nu) - np.outer(up, J[2])) @ rest.T @ np.linalg.solve(rest @ rest.T + 1e-5 * np.eye(2), e[:2] - J[:2] @ dq)
                q[robot.qadr] = np.clip(q[robot.qadr] + np.clip(dq, -.2, .2), *robot.range.T)
        d.qpos[:] = linked(m, q)
        mujoco.mj_forward(m, d)
        short = max(abs(P0[i][2] + drop * step / n - where(i)[2]) for i in range(len(robot.feet)))
        if short > .02 * robot.height + .002 or min(lowest(m, d, g) for g in robot.solid) < floor + drop * step / n - .006:
            return np.array(poses), False                           # out of reach, or a knee is on the floor first
        poses.append(q[robot.qadr].copy())
    return np.array(poses), True


def way_up(robot, pose):
    """Joint targets over time for getting up: slowly out of the lowest pose, and gently into the last. And whether the trunk lies on the floor at first."""
    poses, lies = fold(robot, pose)
    t = np.clip((np.arange(225) * CTRL_DT - .5) / 2.5, 0, 1)
    x = (1 - t * t * (3 - 2 * t)) * (len(poses) - 1)
    return np.stack([np.interp(x, np.arange(len(poses)), c) for c in poses.T], 1), lies


def on_floor(robot, pose):
    """How high the robot's frame is when its joints stand like this and its lowest point is on the floor, m."""
    d, q = mujoco.MjData(robot.model), robot.home.copy()
    q[robot.qadr] = pose
    d.qpos[:] = linked(robot.model, q)
    mujoco.mj_forward(robot.model, d)
    return q[robot.fq + 2] + .001 - min(lowest(robot.model, d, g) for g in robot.solid)


def stand(robot, sim, pose, rng):
    """Does it hold its standing pose, also where the floor does not help? Does it get up by itself? `sim` has the loose gears."""
    E, r, n = EXAM, sim.r, EXAM["stand_worlds"]

    def test(U, floors, rise):
        """U: joint targets over time. Every floor at full and at reduced strength, n worlds each."""
        tall, h = on_floor(robot, U[-1]) + robot.lift, r.home.copy()
        h[r.qadr], h[r.fq + 2] = U[0], on_floor(robot, U[0])
        linked(r.model, h)
        W = []
        for mu in floors:
            for s in (1.0, E["weak"]):
                for m in worlds(r, n, rng, 1.0, (s, s), fed=False):      # standing asks for few amps: the volts hardly fall, and 70% has a sagging battery in it
                    m.geom_friction[:, 0] = mu
                    hard_floor(m)
                    if not rise:                                  # it holds still
                        m.actuator_forcerange[:] *= robot.firm[:, None]
                        m.actuator_gainprm[:, 0] *= robot.firm
                        m.actuator_biasprm[:, 1] *= robot.firm
                    W.append(m)
        script = lambda k, qpos, qvel, alive: np.tile(U[min(k, len(U) - 1)], (len(W), 1))
        script.n = len(W)
        M = sim.run(None, len(U) * CTRL_DT, models=W, starts=np.tile(r.start_state(h), (len(W), 1)), policy=script, path=True, low=-1)
        end = M["path"][:, -1]
        ok = ~M["fell"] & (end[:, 2] >= (E["risen"] if rise else E["held"]) * tall) & (end[:, 4] > E["level"])
        nonlocal low
        low = (h[r.fq + 2] + robot.lift) / tall
        return ok.reshape(len(floors), 2, n).mean(2), (M["torque_rms"] * (1 if rise else robot.firm) / robot.full).reshape(len(floors), 2, n, -1).mean(2)

    low = 1.0
    ok, load = test(np.tile(pose, (200, 1)), (E["no_grip"], E["grip"]), False)
    out = dict(held_no_grip=float(ok[0, 0]), held_grip=float(ok[1, 0]), held_no_grip_weak=float(ok[0, 1]), held_grip_weak=float(ok[1, 1]),
               load={a: round(float(v), 2) for a, v in zip(robot.names, load[:, 0].max(0))}, rise=None)
    if len(robot.feet) >= 4:
        U, lies = way_up(robot, pose)
        ok, _ = test(U, (E["slippery"], E["grippy"]), True)
        out["rise"] = dict(from_floor=lies, from_height=round(float(low), 2), slippery=float(ok[0, 0]), grippy=float(ok[1, 0]), slippery_weak=float(ok[0, 1]), grippy_weak=float(ok[1, 1]))
    return out


def weak_copies(robot, walker, sim, speed, rng):
    """The same robot with servos that give half of what their label says, and how weak they may get."""
    E = EXAM
    hottest = lambda M, i: float(M["own"][i].mean(0).max())
    M = hard(walker, sim, E["few"], rng, E["copies"])
    out = dict(worlds=E["few"], walked=int(walked(M, speed, robot.height).sum()), hottest=round(hottest(M, slice(None)), 2), works_down_to=None)
    n = E["ladder_worlds"]
    M = hard(walker, sim, n * len(E["ladder"]), rng, models=[m for k in E["ladder"] for m in worlds(sim.r, n, rng, 1.0, (k, k))])
    ok = walked(M, speed, robot.height)
    for i, k in enumerate(E["ladder"]):
        j = slice(i * n, i * n + n)
        if ok[j].sum() < n - 1 or hottest(M, j) > E["hot"]:
            break
        out["works_down_to"] = k
    return out


SHOVES = (.1, .2, .3, .4, .6, .8)      # m/s


def evaluate(robot, gait, threads=None, seed=12345, worlds_n=None, payload=True, supply=None):
    """The exam: see EXAM.md. gait: a gait of this tool, or an `Outside` controller. Everything here uses worlds
    the search never saw, and a finer physics too. payload: also weak copies of the servos and how much more it can carry.
    supply: what feeds the servos, in words, like "4 AA NiMH": the amps of this walk pull its volts down, and all worlds get the strength that is left.
    out["_fall"] is not for JSON: None, or dict(states, seconds, fell, sim_robot) of a typical world in which it failed."""
    E, walker, rng, supply = EXAM, walker_for(gait), np.random.default_rng(seed), supply or robot.supply
    robot.fed = None
    sim, loose = Sim(robot, threads), Sim(with_play(robot, robot.play, fine=False), threads)
    out = {}
    M = walker.run(sim, 1, 10.0, record=True)
    whole, states = M["states"][0], M["states"][0][walker.lead * int(round(CTRL_DT / robot.model.opt.timestep)):]
    out["supply"] = None
    if supply:
        out["supply"], robot.fed = feeding(robot, supply, float(M["amps"][0]))
        loose.r.fed = robot.fed
    out["distance_10s"] = float(M["distance"][0])
    out["speed"] = speed = out["distance_10s"] / 10
    out["fell"] = bool(M["fell"][0])
    out["drift"] = float(M["side"][0])
    out["heading_off"] = round(math.degrees(float(M["yaw"][0])), 1)
    out["foot_on_ground"] = M["down"][0].round(2).tolist()
    out["trunk_drags"] = float(M["drag"][0])
    out["slip"] = float(M["slip"][0])
    out["power_w"] = float(M["power"][0])
    out["peak_torque"] = {n: round(float(v), 3) for n, v in zip(robot.names, M["torque_max"][0])}
    fine = robot.model.__copy__()
    fine.opt.timestep, fine.opt.iterations, fine.opt.ls_iterations = .001, 100, 50
    fine.opt.cone = mujoco.mjtCone.mjCONE_ELLIPTIC
    F = walker.run(sim, 1, 10.0, models=[fine])
    out["fine_physics"] = dict(distance=float(F["distance"][0]), fell=bool(F["fell"][0]))
    out["sinks_in"] = sinks_in(robot, states)
    if not isinstance(robot.source, dict):
        out["drawn_into"] = drawn_into(robot, [robot.home, *states[::40, 1:1 + robot.model.nq]])
    n, before = worlds_n or E["worlds"], copy.deepcopy(rng)
    H = hard(walker, loose, n, rng)
    out["begins"] = begins = 0.0 if robot.terrain == "flat" else BEGINS
    ok = walked(H, speed, robot.height, begins=begins)
    out["_fall"] = None if ok.all() else typical_fall(robot, walker, loose, n, before, H, ok)
    if robot.fed is not None:                               # servos that switch off are counted here, once. The other tests ask something else
        robot.fed = loose.r.fed = np.maximum(robot.fed, OFF)
    out["disturbed"] = dict(worlds=n, walked=int(ok.sum()), calm=int(H["calm"].sum()), fell=int(H["fell"].sum()),
                            median_distance=float(np.median(H["distance"])), worst_distance=float(H["distance"].min()))
    out["load"] = {a: round(float(v), 2) for a, v in zip(robot.names, np.maximum(M["torque_rms"][0] / robot.full, H["load"].mean(0)))}
    out["rated"] = min((s["rated"] for s in robot.servos.values() if s.get("rated")), default=None)      # what the maker allows for long, where he says it
    out["stop"] = stop_and_go(walker, loose, speed, rng) if walker.stops else None
    if not isinstance(gait, dict):
        out["own_stop"] = stop_by_itself(walker, loose, rng) if walker.over and (walker.over - walker.lead) * CTRL_DT <= 20 else None
        out["not_tested"] = ["stopping on command"] * (not walker.stops) + ["turning"] * (not walker.turns or not walker.stops) + ["getting up (fewer than four feet)"] * (len(robot.feet) < 4)
    if robot.terrain == "flat":
        floor = Sim(with_play(Robot(robot.source, f"bumps:{E['bump']}", robot.servo_name, robot.facts is not None), robot.play, fine=False), threads)
        floor.r.fed = robot.fed
        B = hard(walker, floor, E["few"], rng)
        floor.close()
        out["bumps"] = dict(height=E["bump"], worlds=E["few"], walked=int(walked(B, speed, robot.height).sum()))
    out["stand"] = stand(robot, loose, walker.rest(robot, sim), rng)
    out["play"] = {}
    for deg in (robot.play, 2 * robot.play):
        worn = Sim(with_play(robot, deg), threads)
        B = walker.run(worn, 3, 10.0, latency=np.arange(3))
        worn.close()
        out["play"][f"{deg:g}"] = 0.0 if B["fell"].any() else float(np.median(B["distance"])) / 10
    # one shove at increasing strength: from 8 sides, each at 4 moments of the step
    out["shove"] = 0.0
    for v in SHOVES:
        k = np.arange(32)
        late, side = 125 + 7 * (k // 8), v * np.stack([np.cos(k * np.pi / 4), np.sin(k * np.pi / 4)], 1)
        S = walker.run(sim, 32, 6.0, push={int(t): side * (late == t)[:, None] for t in set(late)})
        if S["fell"].mean() > .1:
            break
        out["shove"] = v
    if payload:
        out["copies"] = weak_copies(robot, walker, loose, speed, rng)
        out["spare_kg"], out["spare_kg_more"], out["spare_check"] = spare_weight(robot, walker, speed, threads) if not out["fell"] else (0.0, False, None)
    out["power"] = power_plan(robot, float(M["amps"][0]), float(max(M["amps_max"][0], np.median(H["amps_max"]))))
    out["weights"] = weights(robot)
    if isinstance(gait, dict):
        if np.any(gait["fb"]):
            B = hard(Own(dict(gait, fb=np.zeros_like(np.array(gait["fb"])).tolist())), loose, n, rng)
            out["walked_without_sensor"] = int(walked(B, speed, robot.height).sum())
        out["seconds_to_learn"], out["walks_tried"] = gait.get("seconds"), gait.get("evals")
    else:
        gait.senses(whole)
        out["needs"] = gait.needs
    loose.close()
    sim.close()
    out["mass"], out["height"], out["length"], out["joints"] = robot.mass, robot.height, max(robot.size, robot.height), robot.nu
    out.update(judge(robot, out))
    return out, states


def sinks_in(robot, states):
    """Parts that overlap as drawn do not touch in the simulation. Which of them goes deepest while it walks, and how much deeper than drawn (m)?"""
    m, d, ex = robot.model, mujoco.MjData(robot.model), {frozenset(p) for p in robot.overlaps}
    name = lambda g: m.body(m.geom_bodyid[g]).name
    rods = {int(m.jnt_bodyid[a]) for a, _, _ in coupled(m)}   # they turn on pins inside their neighbours
    P = [(a, b) for a in robot.solid for b in robot.solid if a < b and frozenset((name(a), name(b))) in ex and not rods & {int(m.geom_bodyid[a]), int(m.geom_bodyid[b])}]

    def gaps(q):
        d.qpos[:] = q
        mujoco.mj_kinematics(m, d)
        return np.array([min(0, mujoco.mj_geomDistance(m, d, a, b, .01, None)) for a, b in P])

    if not P:
        return None
    more = gaps(robot.home) - np.min([gaps(s[1:1 + m.nq]) for s in states[::8]], 0)
    k = int(more.argmax())
    return dict(parts=[harmless(name(g)) for g in P[k]], deeper=float(more[k]))


def cannot_stand(robot, st):
    """Why no gait helps this body, from the standing test (`stand`): it sinks, or it cooks its servos while it does nothing. Empty if it stands."""
    E, (n, x) = EXAM, max(st["load"].items(), key=lambda kv: kv[1])
    if min(st["held_no_grip"], st["held_grip"]) < E["half"]:
        where = "It cannot hold itself up" if st["held_grip"] < E["half"] else "It stands only because its feet push sideways against the floor; on a smooth floor it sinks"
        return [f"{where}: the servos are too weak for the standing pose, even at full strength. Stronger servos, shorter legs, feet closer under the hips, or less weight."]
    return [heat_says(robot, n, x, "just standing")] if x > E["hot"] else []


def heat_says(robot, n, x, doing):
    fix = "Run `motors`, shorten the legs, or cut weight." if robot.facts is None else "Stronger servos, shorter legs, or less weight."
    return f"It cooks its servos: {doing}, {n} averages {x:.0%} of its stall torque. At more than half a servo overheats within a few minutes or less, so this is a stunt, not a walk. {fix}"


def judge(robot, r):
    """A verdict in words, and what to change. The limits and their reasons: EXAM.md."""
    E, bad, warn = EXAM, list(r.get("impossible", [])), list(robot.doubts)
    D, L, theirs = r["disturbed"], r["length"], "not_tested" in r                # a controller of their own: itwalks cannot search for it
    longer = "make its steps slower and softer." if theirs else "search longer."
    v, share = min(r["speed"], D["median_distance"] / E["seconds"]), lambda k, n: k / max(n, 1)
    if r["fell"]:
        bad.append("It falls over even in the ideal world. Widen the stance, lower the body, enlarge the feet, or " + ("slow its steps down." if theirs else "search longer (--walks 60000)."))
    elif r["speed"] < max(E["still"][0], E["still"][1] * L):
        bad.append(f"It stays up but barely moves: {r['speed'] * 100:.1f} cm/s. Give the legs more reach (joint ranges, longer links), stronger servos, or less weight; for a robot with fewer than 4 feet also try --imu."
                   + (f" It went {r['drift']:.2f} m sideways: the exam expects forward to be +x." if r["drift"] > 4 * abs(r["distance_10s"]) + .1 else "")
                   + (" It walks backwards: the exam expects forward to be +x." if r["speed"] < -E["still"][0] else ""))
    elif r["distance_10s"] < r.get("begins", 0):
        ground = str(robot.terrain).partition(":")[0].replace("rough", "rough ground")
        bad.append(f"It never got onto the {ground}, {r['begins']:.2f} m ahead: in 10 s it went {r['distance_10s']:.2f} m. Try lower or flatter ground, longer legs, or a faster walk.")
    elif share(D["calm"], D["worlds"]) < E["half"]:
        bad.append(f"It walks only in the ideal world: with ordinary faults (friction, weight, weak servos, delay, 2 degrees of gear play) it falls by itself in {D['worlds'] - D['calm']} of {D['worlds']} worlds. "
                   "Lower the body, widen the stance, enlarge the feet, or " + longer)
    elif share(D["walked"], D["worlds"]) < E["clean"]:
        alone, nudged = D["worlds"] - D["calm"], D["fell"] - (D["worlds"] - D["calm"])
        why = (f"{alone} fell by themselves, {nudged} after a nudge of {E['nudge']} m/s" if D["fell"] else "in the others it stays up but hardly gets on")
        few = share(D["walked"], D["worlds"]) < E["half"]              # more of them fail than walk: the one on the bench will rather fail too
        (bad if few else warn).append(f"{'It fails more often than it walks' if few else 'Fragile'}: with all faults at once it kept walking in only {D['walked']} of {D['worlds']} changed worlds ({why}). Lower the body, widen the stance, or " + longer)
    if not bad and v < max(E["slow"][0], E["slow"][1] * L):
        (bad if v < max(E["still"][0], E["still"][1] * L) else warn).append(
            f"It only creeps: {max(v, 0) * 100:.1f} cm/s in a typical changed world, less than {'a twentieth' if v < E['still'][1] * L else 'a tenth'} of its length per second or not much more than the play in its gears. Longer steps: more joint range, longer links, less weight.")
    st, limit = r["stand"], E["clean"]
    sinks = cannot_stand(robot, st)
    bad = sinks + bad                                                  # who cannot stand cannot walk: that comes first
    if min(st["held_no_grip"], st["held_grip"]) >= E["half"] and min(st["held_no_grip"], st["held_grip"], st["held_no_grip_weak"], st["held_grip_weak"]) < limit:
        warn.append("It stands with fresh servos, but not when they are warm and the battery is low (70% of their torque). Stronger servos, shorter legs or less weight.")
    up = st["rise"]
    if up and not bad:
        first = "from lying on its trunk" if up["from_floor"] else "from its lowest pose"
        if min(up["slippery"], up["grippy"]) < limit:
            floor = "on any floor" if max(up["slippery"], up["grippy"]) < limit else "on a slippery floor" if up["slippery"] < limit else "on a floor with good grip, where the feet cannot slide"
            warn.append(f"It cannot get up by itself {first} {floor}. Lift it into its pose, also after every fall, or use stronger servos or shorter thighs.")
        elif min(up["slippery_weak"], up["grippy_weak"]) < limit:
            warn.append(f"It gets up {first} only with fresh servos and a full battery, not at 70% of their torque. Stronger servos or less weight.")
    # heat: a third of stall is what makers allow for long
    for load, doing in ((r["load"], "walking"), (st["load"], "just standing")):
        n, x = max(load.items(), key=lambda kv: kv[1])
        many = sum(y > E["warm"] for y in load.values())
        fix = "Run `motors`, shorten the legs, or cut weight." if robot.facts is None else "Stronger servos, shorter legs, or less weight."
        if x > E["hot"]:
            bad += [heat_says(robot, n, x, doing)] * (heat_says(robot, n, x, doing) not in bad)
        elif x > E["warm"]:
            warn.append(f"{many} of {robot.nu} servos will overheat after some minutes: {doing}, {n} averages {x:.0%} of its stall torque (a third is about the most a servo can give for long). {fix}")
    fed = r.get("supply")
    if fed:
        warn, fails = fed["warn"] + warn, fed.get("fails", [])
        if (bad or share(D["walked"], D["worlds"]) < E["clean"]) and fed["strength"][0] < .6 and not fails and not sinks:
            (bad if bad else warn).insert(0, f"The battery is too weak for it: {fed['says']}. Try a stronger one before you change the body.")
        bad = fails + bad                                              # it burns the servos, or they do not even start: whatever the walk does
    if bad:
        if not isinstance(robot.source, dict) and sideways(robot):
            bad.insert(0, SIDEWAYS)
        return dict(verdict="DOES NOT WALK", problems=bad + warn)
    s = r.get("stop")
    o = r.get("own_stop")
    if o and share(o["upright"], o["came"]) < limit:
        warn.append(f"It falls when it stops: {o['came'] - o['upright']} of the {o['came']} that were still up at {o['at']:g} s fell when it stopped by its own clock. Slow down before you stop, bring the feet together, or enlarge them.")
    if s is None:                                                   # not tested, and `not_tested` says so
        pass
    elif share(s["upright"], s["worlds"]) < limit:
        when = max(s["fell_when"], key=s["fell_when"].get)
        says = dict(walking="while walking", stopping="when it stops", starting="when it starts again", turning="when it turns")[when]
        warn.append(f"It does not survive stop and go: {s['worlds'] - s['upright']} of {s['worlds']} fell in a walk with a stop in between, most of them {says}. Bring the feet together before stopping, slow the change down, or enlarge the feet.")
    elif share(s["again"], s["upright"]) < limit:
        warn.append(f"After a stop it walked on in only {s['again']} of {s['upright']} worlds.")
    elif s["creep"] > .5 * r["speed"]:
        warn.append(f"It does not stand still when told to: it goes on at {s['creep'] * 100:.0f} cm/s.")
    if s and s["turn_rate"] is not None and s["turn_rate"] < E["turns"] and "not_tested" in r:
        warn.append(f"It does not turn: act() takes `turn`, but with turn = 1 and -1 it turned {max(0, s['turn_rate']):.0f} deg/s.")
    ride = r.get("steering")
    if ride and "rides" in ride and ride["upright"] < limit * ride["rides"]:
        warn.append(f"It may fall when the command changes: {ride['upright']} of {ride['rides']} rides with random commands stayed up. Give one command at a time, or enlarge the feet.")
    b = r.get("bumps")
    if b and share(b["walked"], b["worlds"]) < limit:
        warn.append(f"Flat floors only: on bumps of {b['height'] * 1000:.0f} mm (a cable, the edge of a rug) it kept walking in {b['walked']} of {b['worlds']} worlds. Lift the feet higher or make them round and larger.")
    fp = r["fine_physics"]
    if fp["fell"] or fp["distance"] < .6 * r["distance_10s"]:
        warn.append(f"Finer physics disagrees ({fp['distance']:.2f} m against {r['distance_10s']:.2f} m): this gait leans on simulator error. "
                    + ("Run again with another --seed." if robot.facts is None else "Make its steps slower and softer."))
    into = r.get("sinks_in")
    if into and into["deeper"] > E["sunk"]:
        warn.append(f"Parts go through each other: {' and '.join(into['parts'])} overlap as drawn, so the simulation lets them pass, and while walking they sink {into['deeper'] * 1000:.0f} mm deeper. Draw them apart, or they will jam.")
    if r.get("drawn_into"):
        warn.append(drawn_into_says(r["drawn_into"]) + ".")
    if r["trunk_drags"] > .05:
        warn.append("The trunk touches the ground while walking. Lift it higher, or bend the knees less.")
    if r["slip"] > .35 * max(r["speed"], .02):
        warn.append(f"The feet slide ({r['slip']:.2f} m/s while touching). Real grip will change the speed. Rubber feet, or a gait that lifts them.")
    needs = r.get("needs")
    if needs and needs["joint_angles"] and any(not s.get("bus") and s["name"] != "from model" for s in robot.servos.values()):
        warn.append("The controller reads joint angles, but this servo has no line that reports them. Use the angles you commanded instead, or a serial-bus servo.")
    p, kg = r.get("power"), r.get("weights")
    got = named_supply(fed["text"]) if fed else None
    # what the battery weighs. A lithium pack for ten minutes, or the cells that were named (about 30 g for an AA, 13 g for an AAA); of anything else we do not know it
    pack = p and (("one for ten minutes", p["ten_minutes"]["grams"]) if not got or got["lithium"] else (got["name"], got["cells"] * (got["sup"]["source"]["parallel"] or 1) * {"AA": 30, "AAA": 13}[got["size"]]) if got["cells"] and got["size"] in ("AA", "AAA") else None)
    if pack and kg and "spare_kg" in r and pack[1] / 1000 > kg["trunk"] + r["spare_kg"]:
        warn.append(f"No weight left for the battery: {pack[0]} weigh{'s' * (not got or got['lithium'])} about {pack[1]} g, but the trunk is declared as {kg['trunk'] * 1000:.0f} g "
                    f"for frame, battery and electronics together, and the robot can carry only {r['spare_kg'] * 1000:.0f} g more. Give the trunk its real weight, or use fewer or smaller servos.")
    return dict(verdict="WALKS, WITH PROBLEMS" if warn else "WALKS", problems=warn)


def exam_rows(r):
    """The exam as (test, result) in words, for the report and the command line."""
    D, st, s, c, up = r["disturbed"], r["stand"], r.get("stop"), r.get("copies"), r["stand"]["rise"]
    pc = lambda x: f"{x:.0%}"
    hot, warm = max(r["load"].items(), key=lambda kv: kv[1]), max(st["load"].items(), key=lambda kv: kv[1])
    rows = [("Ideal world", "falls" if r["fell"] else f"{r['distance_10s']:.2f} m in 10 s; with all faults typically {D['median_distance']:.2f} m"),
            ("All faults at once", f"kept walking in {D['walked']} of {D['worlds']} worlds ({D['worlds'] - D['calm']} fell before the nudge, {D['fell'] - D['worlds'] + D['calm']} after it)"),
            ("Stop, go" + (", turn" if s and s["turn_rate"] is not None else ""), "not tested: act() has no `forward`" if s is None else f"{s['upright']} of {s['worlds']} stayed up"
             + (f", turns {s['turn_rate']:.0f} deg/s" if s["turn_rate"] is not None and not r.get("steering") else ""))]      # else the line about steering says it
    o, fed = r.get("own_stop"), r.get("supply")
    if o:
        rows.append(("Stops by itself", f"{o['upright']} of {o['came']} that walked until {o['at']:g} s stayed up"))
    if "supply" in r:
        rows.insert(1, ("Battery", fed["says"] if fed else "counted with full volts: name the battery with --power"))
    if r.get("bumps"):
        rows.append((f"Bumps of {r['bumps']['height'] * 1000:.0f} mm", f"kept walking in {r['bumps']['walked']} of {r['bumps']['worlds']} worlds"))
    rows += [("Holds its pose", f"{pc(min(st['held_grip'], st['held_no_grip']))} of the worlds, {pc(min(st['held_grip_weak'], st['held_no_grip_weak']))} at 70% strength (lower figure of a floor with and without grip)"),
             ("Gets up", "not tested: with fewer than four feet somebody has to set it up" if not up else
              ("" if up["from_floor"] else f"from its lowest pose, {pc(up['from_height'])} of its height (the joints do not fold further): ") + f"slippery floor {pc(up['slippery'])}, grippy {pc(up['grippy'])}; at 70% strength {pc(up['slippery_weak'])}, {pc(up['grippy_weak'])}"),
             ("Hottest servo", f"{hot[0]} at {pc(hot[1])} of stall torque walking; {warm[0]} at {pc(warm[1])} standing" + (f"; its maker allows {pc(r['rated'])} for long" if r.get("rated") else ""))]
    if c:
        rows.append(("With cheap copies", f"(45-60% of the torque counted here) kept walking in {c['walked']} of {c['worlds']} worlds, hottest servo at {pc(c['hottest'])} of what it can really do{' (it would overheat in minutes)' if c['hottest'] > EXAM['hot'] else ''}; "
                     + (f"works down to {pc(c['works_down_to'])} of it without falls or overheating" if c["works_down_to"] else "needs all of it")))
    if r.get("spare_kg") is not None:
        k = r["spare_check"]
        rows.append(("Can carry", (f"{'more than ' if r['spare_kg_more'] else ''}{r['spare_kg']:.2f} kg on the trunk ({k['walked']} of {k['worlds']} worlds with all faults)" if r["spare_kg"] else "nothing more")))
    return rows


# ------------------------------------------------------------------ exports

CONTROLLER = '''"""{name}: the gait found by itwalks, as plain numpy. All angles in radians.

    act(t, qpos, qvel, {takes}) -> {{joint: angle}}

Call it 50 times a second with the time in seconds. It starts from the standing pose, whatever t it first gets. qpos and qvel are
those of robot.xml; this gait {reads}.
forward: 1 = full speed, 0 = stand still, -1 = back. side: 1 = left, -1 = right. turn: 1 = left, -1 = right. {can}

In MuJoCo, without names, and with go=0 to stand still, so that forward=0 can also mean stepping on the spot:

    model = mujoco.MjModel.from_xml_path("robot.xml"); data = mujoco.MjData(model)
    mujoco.mj_resetDataKeyframe(model, data, 0)
    c = Controller(model); data.ctrl[:] = c.act(model, data)
"""
import numpy as np

JOINTS = {names}
FREQ = {freq!r}      # steps per second
HOME = np.array({home})      # the standing pose
LOW, HIGH = np.array([{lo},
                      {hi}])
GAIT = np.array({gait})      # offset, sin, cos, sin 2a, cos 2a; one column per joint
STEER = {steer}      # what forward - 1, side and turn add to GAIT
BACK = {back!r}     # how hard it may go backwards
FEEDBACK = np.array({fb})   # per joint: roll, pitch, heading, and their rates / 10
YAW0, QADR, VADR = {yaw!r}, {qadr}, {vadr}


class Controller:
    def __init__(self, model=None):
        self.k, self.stick, self.ref = 0, np.array([1.0, 0, 0, 1]), 0.0

    def act(self, model, data, forward=1, side=0, turn=0, go=1):
        self.k += 1
        return self.targets((self.k - 1) * 0.02, data.qpos, data.qvel, forward, side, turn, go)

    def targets(self, t, qpos, qvel, forward=1, side=0, turn=0, go=1, dt=0.02):
        """t: seconds since the first step. dt: since the last one."""
        want = np.array([np.clip(forward, -BACK, 1), np.clip(side, -1, 1), np.clip(turn, -1, 1), float(bool(go))])
        self.stick += np.clip(want - self.stick, -2.5 * dt, 2.5 * dt)       # a command takes effect over 0.4 s
        v, s, r, on = self.stick
        e = np.array([v - 1, s, r * (1 - 0.6 * abs(v))])            # turns less sharply while it also walks
        a = 2 * np.pi * FREQ * t
        W = GAIT if STEER is None else GAIT + np.tensordot(e, STEER, 1)
        u = HOME + min(1, t / 0.4) * on * (np.array([1, np.sin(a), np.cos(a), np.sin(2 * a), np.cos(2 * a)]) @ W)
        if FEEDBACK.any():
            w, x, y, z = qpos[QADR + 3:QADR + 7]
            c, s = np.cos(YAW0 / 2), -np.sin(YAW0 / 2)
            w, x, y, z = w * c - z * s, x * c + y * s, y * c - x * s, w * s + z * c
            roll = np.arctan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y))
            pitch = np.arcsin(np.clip(2 * (w * y - z * x), -1, 1))
            yaw = np.arctan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
            if STEER is not None and abs(e[2]) > 0.02:
                self.ref = yaw                                      # while it turns, any heading is the right one
            yaw = (yaw - self.ref + np.pi) % (2 * np.pi) - np.pi
            g = qvel[VADR + 3:VADR + 6]
            c, s = np.cos(YAW0), np.sin(YAW0)
            sig = np.array([roll, pitch, yaw, (c * g[0] - s * g[1]) / 10, (s * g[0] + c * g[1]) / 10, g[2] / 10])
            u = u + FEEDBACK @ np.clip(sig, -1, 1)
        return np.clip(u, LOW, HIGH)


_walk, _t, _last, _going = None, 0.0, 0.0, False


def act(t, qpos, qvel, {takes}):
    global _walk, _t, _last, _going
    if _walk is None or t < _last:                  # the first call, or the clock was set back: a new start
        _walk, _t, _last, _going = Controller(), 0.0, t, False
        _walk.stick[3] = 0
    dt, _last = min(t - _last, 0.1), t              # after a pause it goes on where it was
    go = any(({asked}))
    if _going:
        _t += dt
    elif go:                                        # until it is told to walk for the first time it just stands
        _going, _walk.stick[3], dt = True, 1, 0.02
    u = _walk.targets(_t, qpos, qvel, {passes}, go=go, dt=dt * _going)
    return {{n: float(x) for n, x in zip(JOINTS, u)}}
'''

SKETCH = '''// {name}: walking gait found by itwalks. {n} servos, {freq:.2f} steps per second.
{note}
//
// FIRST RUN: hold the robot up, feet in the air, and open the Serial Monitor (9600 baud). Nothing moves until you ask. Send
//   c  setup: every joint goes to its middle, one leg after another: {middle}. Screw the horns on so that the legs match.
//      Then, always for the chosen servo:
//      5 (and Enter)  choose servo 5      n  the next one      + -  turn it by half a degree      f  reverse it
//      t  test: it moves, and the monitor says which way it should go      p  list all{clock_help}
//      S  save for good      R  forget all trims and directions      x  leave setup
//   g  get up: stand and wait for a command. Once a setup is saved, the robot does this by itself when it gets power.
//   o  all servos off
//
// REMOTE CONTROL: the same Serial Monitor, or a Bluetooth serial module such as an HC-05 on the same serial port (unplug it
// while you upload). One letter is one command:
{keys}// It stops by itself: when no command came for a while (STOP_AFTER){fall_help}, and on a low battery (BATTERY_PIN).
{includes}#if defined(ARDUINO_ARCH_SAMD) || defined(ARDUINO_ARCH_SAM) || defined(ARDUINO_ARCH_MBED)
#define NO_EEPROM                  // these boards cannot remember the setup: S prints a line to paste below instead
#else
#include <EEPROM.h>
#endif
#ifndef PROGMEM                    // the tables live in flash: an Uno has only 2 KB of RAM
#define PROGMEM
#endif
#ifndef pgm_read_word
#define pgm_read_word(p) (*(const uint16_t *)(p))
#endif
#ifndef pgm_read_byte
#define pgm_read_byte(p) (*(const uint8_t *)(p))
#endif
#define REMOTE Serial              // where the commands come from; Serial2, say, if a Bluetooth module sits there

const unsigned long STOP_AFTER = 5000;    // ms without a command until it stops; 0 = walk until x
const int LEG_PAUSE = 250;                // ms between two legs when the servos start: all at once would pull the supply down
// Low battery: battery plus - {r1}k resistor - this pin - 10k resistor - ground. Example: BATTERY_PIN = A0. -1 = not connected
const int BATTERY_PIN = -1;
const float LOW_BATTERY = {low:.1f};           // volts; {cells}. For another battery: write its own number
const float DIVIDER = {ratio};                  // battery volts for each volt at the pin
#if defined(ESP32)
const float ADC_STEP = 3.3 / 4095;
#elif defined(__AVR__) || defined(ARDUINO_ARCH_RENESAS)
const float ADC_STEP = 5.0 / 1023;
#else
const float ADC_STEP = 3.3 / 1023;
#endif

const int N = {n};
const char NAMES[] PROGMEM = "{names} ";
const byte LEG_END[] = {{{legs}}};       // the servos start in these groups
// Tables in units of {unit:g} rad. One column per joint, in the order of NAMES.
const int16_t HOME_[N] PROGMEM = {{{home}}};      // standing
const int16_t LOW_[N] PROGMEM  = {{{lo}}};
const int16_t HIGH_[N] PROGMEM = {{{hi}}};
const int8_t TEST[N] PROGMEM = {{{tests}}};      // degrees that t moves a {tested}
const int BLOCKS = {blocks};
// Rows: offset, sin, cos, sin of the double angle, cos of the double angle.
// First block: walking forward.{blocks_note}
const int16_t GAIT[BLOCKS][5][N] PROGMEM = {{
{gait}}};
const float UNIT = {unit:g}, FREQ = {freq:.4f};

const bool SET_UP = false;         // true: the numbers below are already right for your robot
struct Setup {{ uint16_t id; int8_t dir[N], trim[N]; }};     // trim in half degrees
Setup cal = {{{id}u, {{{dirs}}},
                 {{{trims}}}}};
{imu_const}
#define say(text) REMOTE.println(F(text))
int16_t table(const int16_t *p) {{ return (int16_t)pgm_read_word(p); }}
float angle(int i, float rad) {{ return cal.dir[i] * rad + cal.trim[i] * 0.00872665; }}     // of the servo, from its middle
{driver}

enum {{ LIMP, STANDING, SETTING }};
byte mode = LIMP;
bool walked = false, low = false;
float want[4] = {{0, 0, 0, 0}};      // the stick: forward, side, turn, go
float now_[4] = {{1, 0, 0, 0}};      // the stick as the legs feel it: a command takes effect over 0.4 s
unsigned long heard = 0, next_ = 0, tick = 0;

void sayName(int i) {{
  char c;
  for (const char *p = NAMES; (c = pgm_read_byte(p)); p++) {{
    if (c == ' ') i--;
    else if (i == 0) REMOTE.write(c);
  }}
}}

void way(int i) {{                  // where the test move should go, seen from the robot
  switch (i) {{
{ways}  }}
}}

void halt() {{ want[0] = want[1] = want[2] = want[3] = 0; }}

void letGo() {{ servosOff(); halt(); mode = LIMP; }}

void switchOn(const float *u) {{       // one leg after another
  for (byte k = 0; k < sizeof(LEG_END); k++) {{ sendAll(u, LEG_END[k]); delay(LEG_PAUSE); }}
}}

void standUp() {{
  if (mode == LIMP) startServos();  // again: a dip of the supply may have reset the servo board or a servo
{imu_start}  float u[N];
  for (int i = 0; i < N; i++) u[i] = table(&HOME_[i]) * UNIT;
  halt();
  walked = low = false;
  now_[0] = 1; now_[1] = now_[2] = now_[3] = 0;
  switchOn(u);
  mode = STANDING;
  next_ = millis();
  say("Standing. Waiting for a command.");
}}

void middle(int i, float rad) {{    // all joints in the middle, joint i turned by rad
  float u[N];
  for (int k = 0; k < N; k++) u[k] = k == i ? rad : 0;
  if (mode == SETTING) sendAll(u, N); else switchOn(u);
}}

int pick = 0, number = -1;
void show(int i) {{
  REMOTE.print(i); REMOTE.print(' '); sayName(i);{place}
  REMOTE.print(F("  trim ")); REMOTE.print(cal.trim[i]); REMOTE.println(cal.dir[i] < 0 ? F(" reversed") : F(""));
}}

void save() {{
#ifdef NO_EEPROM
  say("This board cannot save. Paste this over the old line, and set SET_UP to true:");
  REMOTE.print(F("Setup cal = {{{id}u, {{"));
  for (int i = 0; i < N; i++) {{ REMOTE.print(cal.dir[i]); REMOTE.print(i < N - 1 ? F(", ") : F("}}, {{")); }}
  for (int i = 0; i < N; i++) {{ REMOTE.print(cal.trim[i]); REMOTE.print(i < N - 1 ? F(", ") : F("}}}};\\n")); }}
#else
  EEPROM.put(0, cal);
#if defined(ESP32) || defined(ESP8266) || defined(ARDUINO_ARCH_RP2040)
  EEPROM.commit();
#endif
  say("Saved.");
#endif
}}

bool load() {{                      // false: never saved, or saved by a robot with other joints
#ifdef NO_EEPROM
  return SET_UP;
#else
#if defined(ESP32) || defined(ESP8266) || defined(ARDUINO_ARCH_RP2040)
  EEPROM.begin(sizeof(Setup));
#endif
  Setup s;
  EEPROM.get(0, s);
  if (s.id != cal.id) return SET_UP;
  cal = s;
  return true;
#endif
}}

void choose() {{
  if (number < 0) return;
  if (number < N) {{ pick = number; show(pick); }} else say("There is no such servo.");
  number = -1;
}}

void setupKey(char c) {{
  if (c >= '0' && c <= '9') {{ number = min((number < 0 ? 0 : number) * 10 + c - '0', 999); return; }}
  choose();
  int8_t &trim = cal.trim[pick], &dir = cal.dir[pick];
  switch (c) {{
    case 'n': pick = (pick + 1) % N; break;
    case '+': if (trim < 60) trim++; break;      // more than 30 degrees: rather move the horn by a tooth
    case '-': if (trim > -60) trim--; break;
    case 'f': dir = -dir; break;
    case 'R': for (int i = 0; i < N; i++) {{ cal.dir[i] = 1; cal.trim[i] = 0; }} say("All forgotten. S makes it last."); break;
    case 't':
      sayName(pick); REMOTE.print(F(" moves ")); REMOTE.print({turned}); REMOTE.print(F(" degrees: "));
      way(pick); say(". Other way? Send f.");
      middle(pick, (int8_t)pgm_read_byte(&TEST[pick]) * 0.0174533); delay(1200); middle(pick, 0);
      return;
    case 'p': for (int i = 0; i < N; i++) show(i); return;
{clock_key}    case 'S': save(); return;
    case 'o': letGo(); say("Servos off."); return;
    case 'x': standUp(); return;
    default: return;
  }}
  middle(pick, 0);
  show(pick);
}}

void driveKey(char c) {{
  if (c == 'g') {{ if (mode == STANDING) halt(); else standUp(); return; }}
  if (c == 'o') {{ letGo(); say("Servos off."); return; }}
  if (c == 'c') {{ halt(); middle(0, 0); mode = SETTING; say("Setup. All joints in the middle."); show(pick); return; }}
  if (!strchr("{letters}", c) || !c) return;
  if (mode == LIMP) {{ say("Servos are off. g: get up, c: setup"); return; }}
  if (low) {{ say("Battery low."); return; }}
  if (millis() - heard > 100) {{ want[0] = want[1] = want[2] = 0; want[3] = 1; }}   // after a pause: a new command
  heard = millis();
{cases}  if (c == 'x') halt();
  if (want[3] && !walked) {{ walked = true; tick = 0; now_[3] = 1; }}     // the first step since it stood up: begin as in the simulation
}}

void checkBattery() {{
  static float volts = 0;
  if (BATTERY_PIN < 0) return;
  float v = analogRead(BATTERY_PIN) * ADC_STEP * DIVIDER;
  volts = volts ? volts + 0.02 * (v - volts) : v;           // a jerk of a servo is no empty battery
  if (volts < LOW_BATTERY && !low) {{ low = true; halt(); say("Battery low: stopped. Charge it."); }}
}}

void setup() {{
  REMOTE.begin(9600);
{wire}  bool ready = load();
  startServos();
  for (int i = 0, bad = 0; i < N; i++) if (!answers(i)) {{ if (!bad++) REMOTE.print(F("No answer from: ")); sayName(i); REMOTE.print(i < N - 1 ? F(" ") : F("\\n")); }}
  if (ready) standUp();
  else say("New robot: servos off. Hold it in the air and send c for setup, or g to get up.");
  next_ = millis();
}}

void loop() {{
  if ((long)(millis() - next_) < 0) return;
  next_ += 20;                      // 50 times a second
  if ((long)(millis() - next_) > 100) next_ = millis();     // it was busy with something else: do not hurry after it
  while (REMOTE.available()) if (mode == SETTING) setupKey(REMOTE.read()); else driveKey(REMOTE.read());
  if (mode == SETTING) {{               // a number needs no Enter: a short pause will do
    static byte quiet = 0;
    quiet = number < 0 ? 0 : quiet + 1;
    if (quiet > 25) choose();
  }}
  if (mode != STANDING) return;
  checkBattery();
  if (STOP_AFTER && want[3] && millis() - heard > STOP_AFTER) {{ halt(); say("No command: stopped."); }}
  if (walked) for (int k = 0; k < 4; k++) now_[k] += constrain(want[k] - now_[k], -0.05, 0.05);
  float t = tick * 0.02, a = 6.2831853 * fmod(FREQ * t, 1.0);
  if (walked) tick++;
  float ramp = (t < 0.4 ? t / 0.4 : 1) * now_[3];
  float wave[5] = {{1, sin(a), cos(a), sin(2 * a), cos(2 * a)}};
{stick}  int16_t mix[BLOCKS][5];           // whole numbers: float sums over all tables would take an Uno most of its 20 ms
  for (int c = 0; c < BLOCKS; c++) for (int h = 0; h < 5; h++) mix[c][h] = lround(8192 * ramp * e[c] * wave[h]);
{imu_loop}  float u[N];
  for (int i = 0; i < N; i++) {{
    int32_t s = 0;
    for (int c = 0; c < BLOCKS; c++) for (int h = 0; h < 5; h++) if (mix[c][h]) s += (int32_t)mix[c][h] * table(&GAIT[c][h][i]);
    u[i] = (table(&HOME_[i]) + s / 8192.0) * UNIT;
{imu_use}    u[i] = constrain(u[i], table(&LOW_[i]) * UNIT, table(&HIGH_[i]) * UNIT);
  }}
  sendAll(u, N);
}}
'''

# Free pins of common boards, in the order of the joints. Not in them: the serial port, the pins of a motion sensor (I2C), A0 for the battery, pins that decide how a
# chip starts (strapping), and on an ESP32 those that can only listen. A Pico makes its pulses in pairs: no two pins of its list share one
PINS = {
    "Uno, Nano": ("defined(__AVR_ATmega328P__) || defined(__AVR_ATmega4809__) || defined(ARDUINO_ARCH_RENESAS)", [*range(2, 13), "A1"]),
    "Mega": ("defined(__AVR_ATmega2560__)", [*range(2, 13), *range(22, 35)]),
    "ESP32": ("defined(CONFIG_IDF_TARGET_ESP32)", [13, 18, 19, 23, 25, 26, 27, 32, 33, 4, 16, 17, 14]),
    "Pico": ("defined(ARDUINO_ARCH_RP2040) || defined(ARDUINO_ARCH_MBED_RP2040)", [2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21]),
}

DRIVERS = {
    "pins": ("Servo.h", '''// Boards: {fits}{imu}.
// The signal wires of the servos go straight to the pins of the board (list PINS below, joint 0 first; p shows them). Plus and minus of the servos
// go to their own supply, not to the 5 V pin of the board, and its minus also to a ground pin of the board.
// Library: "Servo", which comes with the Arduino IDE. An ESP32 or a Pico needs none. With a PCA9685 servo board instead: walk ... --board pca9685''', '''
// Signal wire of joint 0, 1, 2...
{pins}#else
#error "This sketch does not know the pins of your board. Delete this line and write them here, one for each joint."
const byte PINS[] = {{}};
#endif
static_assert(sizeof(PINS) >= N, "This board has not enough free pins for all servos. Take a bigger one, or a PCA9685 servo board: walk ... --board pca9685");
const float US_PER_RAD = 636.6;   // 500-2500 us over 180 degrees. A 270 degree servo: 424.4. Test (t) and measure the angle
const int PULSE_MIN = {us_min}, PULSE_MAX = {us_max};   // us. If a servo hums at the end of its way, bring these closer to 1500
bool on[N];                       // which servos get pulses
#if defined(ESP32)                // the chip makes the pulses itself: 65536 steps in 20 ms
void sendPulse(int i, float us) {{
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  if (!on[i]) ledcAttach(PINS[i], 50, 16);
  ledcWrite(PINS[i], lround(us * 3.2768));
#else
  if (!on[i]) {{ ledcSetup(i, 50, 16); ledcAttachPin(PINS[i], i); }}
  ledcWrite(i, lround(us * 3.2768));
#endif
}}
void noPulse(int i) {{ sendPulse(i, 0); }}
#elif defined(ARDUINO_ARCH_RP2040) || defined(ARDUINO_ARCH_MBED_RP2040)      // here too: 20000 steps in 20 ms
void sendPulse(int i, float us) {{
  int s = pwm_gpio_to_slice_num(PINS[i]);
  if (!on[i]) {{ pwm_set_clkdiv(s, clock_get_hz(clk_sys) / 1e6); pwm_set_wrap(s, 19999); pwm_set_enabled(s, true); gpio_set_function(PINS[i], GPIO_FUNC_PWM); }}
  pwm_set_gpio_level(PINS[i], lround(us));
}}
void noPulse(int i) {{ sendPulse(i, 0); }}
#else
Servo servo[N];
void sendPulse(int i, float us) {{
  if (!on[i]) {{ servo[i].writeMicroseconds(lround(us)); servo[i].attach(PINS[i], PULSE_MIN, PULSE_MAX); }}     // first where to, then on: it would jump to its middle
  servo[i].writeMicroseconds(lround(us));
}}
void noPulse(int i) {{ servo[i].detach(); digitalWrite(PINS[i], LOW); }}       // detached in the middle of a pulse, the pin would stay high
#endif
void servosOff() {{ for (int i = 0; i < N; i++) {{ if (on[i]) noPulse(i); on[i] = false; }} }}       // no pulse: the servo lets go
void startServos() {{
  servosOff();
  for (int i = 0; i < N; i++) {{ pinMode(PINS[i], OUTPUT); digitalWrite(PINS[i], LOW); }}
}}
bool answers(int) {{ return true; }}       // servos on pins cannot say whether they are there
void sendAll(const float *rad, int count) {{       // the first `count` servos; the others stay as they are
  for (int i = 0; i < count; i++) {{ sendPulse(i, constrain(1500 + angle(i, rad[i]) * US_PER_RAD, PULSE_MIN, PULSE_MAX)); on[i] = true; }}
}}'''),
    "pwm": ("Adafruit_PWMServoDriver.h", '''// Boards: any Arduino or ESP32, plus {boards} PCA9685 servo driver{s}{imu}.
// Library: "Adafruit PWM Servo Driver Library". Servos need their own supply, not the Arduino's pin.
// {channels}''', '''
const float US_PER_RAD = 636.6;   // 500-2500 us over 180 degrees. A 270 degree servo: 424.4. Test (t) and measure the angle
const int PULSE_MIN = {us_min}, PULSE_MAX = {us_max};   // us. If a servo hums at the end of its way, bring these closer to 1500
// The clock of each PCA9685 should be 25 MHz, but real ones run at 23 to 27, and all pulses are wrong by as much. To measure it: setup,
// choose a servo of that board, wire from its signal pin to CLOCK_PIN, send k. Write the number it prints here and upload again.
const float PWM_CLOCK[] = {{{clocks}}};
const int CLOCK_PIN = 2;
Adafruit_PWMServoDriver board[] = {{{init}}};
float tickUs(int b) {{ return floor(PWM_CLOCK[b] / 204800 + 0.5) * 1e6 / PWM_CLOCK[b]; }}      // length of one of 4096 ticks at 50 Hz
void servosOff() {{ for (int i = 0; i < N; i++) board[i / 16].setPWM(i % 16, 0, 4096); }}      // no pulse: the servo lets go
void startServos() {{
  for (int b = 0; b < {boards}; b++) {{ board[b].begin(); board[b].setOscillatorFrequency(PWM_CLOCK[b]); board[b].setPWMFreq(50); }}
  Wire.setClock(400000);          // the usual 100 kHz is too slow for many servos
  servosOff();
}}
bool answers(int i) {{ Wire.beginTransmission(0x40 + i / 16); return Wire.endTransmission() == 0; }}
void sendAll(const float *rad, int count) {{       // the first `count` servos; the others stay as they are
  float us[{boards}];
  for (int b = 0; b < {boards}; b++) us[b] = tickUs(b);
  for (int i = 0; i < count; i++)
    board[i / 16].setPWM(i % 16, 0, lround(constrain(1500 + angle(i, rad[i]) * US_PER_RAD, PULSE_MIN, PULSE_MAX) / us[i / 16]));
}}
void measureClock(int i) {{
  int b = i / 16;
  float sum = 0, sent = lround(1500 / tickUs(b)) * tickUs(b);
  board[b].setPWM(i % 16, 0, lround(1500 / tickUs(b)));
  pinMode(CLOCK_PIN, INPUT);
  for (int k = 0; k < 20; k++) sum += pulseIn(CLOCK_PIN, HIGH, 50000) / 20.0;
  if (sum < 1200 || sum > 1800) {{ REMOTE.println(F("No servo pulse on CLOCK_PIN.")); return; }}
  REMOTE.print(F("PWM_CLOCK of board ")); REMOTE.print(b); REMOTE.print(F(": ")); REMOTE.println((long)(PWM_CLOCK[b] * sent / sum));
}}'''),
    "feetech": ("SCServo.h", '''// These are serial-bus servos: a PCA9685 cannot drive them.
// Boards: a board with a free Serial1 (ESP32, Mega, Teensy), plus a Feetech bus servo adapter{imu}.
// Library: "SCServo" from Feetech. First give the servos the ids 1, 2, 3... one at a time, in the order of the joints below.''', '''
SMS_STS bus;
uint8_t ids[N], acc[N];
int16_t pos[N];
uint16_t vel[N];
int holding = 0;                  // so many servos are switched on
void servosOff() {{ for (int i = 0; i < N; i++) bus.EnableTorque(i + 1, 0); holding = 0; }}
void startServos() {{
  Serial1.begin(1000000);         // on an ESP32: Serial1.begin(1000000, SERIAL_8N1, RX_PIN, TX_PIN)
  bus.pSerial = &Serial1;
  for (int i = 0; i < N; i++) {{ ids[i] = i + 1; acc[i] = 0; vel[i] = 0; }}   // 0: as fast as it can
  servosOff();
}}
bool answers(int i) {{ return bus.Ping(i + 1) == i + 1; }}
void sendAll(const float *rad, int count) {{       // the first `count` servos; the others stay as they are
  for (int i = 0; i < count; i++) pos[i] = constrain(2048 + angle(i, rad[i]) * 651.9, 0, 4095);   // 4096 steps a turn
  for (; holding < count; holding++) bus.EnableTorque(holding + 1, 1);
  bus.SyncWritePosEx(ids, count, pos, vel, acc);
}}'''),
    "dynamixel": ("Dynamixel2Arduino.h", '''// These are serial-bus servos: a PCA9685 cannot drive them.
// Board: OpenRB-150 (an Uno or Mega with a DYNAMIXEL Shield does not work with this sketch: the shield takes the port that this sketch talks to you on){imu}. Library: "Dynamixel2Arduino".
// First use DYNAMIXEL Wizard to give the servos the ids 1, 2, 3... in the order of the joints below, and 1000000 baud.''', '''
const int DIR_PIN = -1;
Dynamixel2Arduino bus(Serial1, DIR_PIN);
int holding = 0;                  // so many servos are switched on
void servosOff() {{ for (int i = 1; i <= N; i++) bus.torqueOff(i); holding = 0; }}
void startServos() {{
  bus.begin(1000000);
  bus.setPortProtocolVersion(2.0);
  servosOff();                    // the mode can only be changed while the servo is off
  for (int i = 1; i <= N; i++) bus.setOperatingMode(i, OP_POSITION);
}}
bool answers(int i) {{ return bus.ping(i + 1); }}
void sendAll(const float *rad, int count) {{       // the first `count` servos; the others stay as they are
  for (; holding < count; holding++) bus.torqueOn(holding + 1);
  for (int i = 0; i < count; i++) bus.setGoalPosition(i + 1, 180 + angle(i, rad[i]) * 57.2958, UNIT_DEGREE);
}}'''),
}

IMU_CODE = '''
// Posture feedback from an MPU6050, mounted flat: its x axis forward, y left, z up.
const float FALLEN = 0.8;                 // rad: leaning further than this for 0.2 s is a fall, and the servos let go
const int16_t GAIN[N][6] PROGMEM = {{{gain}}};    // in 1/1000
const float TC = {c:.4f}, TS = {s:.4f};   // travel direction against the body's x axis
float roll_ = 0, pitch_ = 0, yaw_ = 0, bias[3] = {{0, 0, 0}};
byte down = 0, lost = 0;                  // steps in a row on its side, and without an answer from the sensor

bool readImu(float *a, float *g) {{
  int16_t v[7];
  Wire.beginTransmission(0x68); Wire.write(0x3B); Wire.endTransmission(false);
  if (Wire.requestFrom(0x68, 14) != 14) return false;
  for (int i = 0; i < 7; i++) {{ int hi = Wire.read(); int lo = Wire.read(); v[i] = (int16_t)((hi << 8) | lo); }}
  for (int i = 0; i < 3; i++) {{ a[i] = v[i] / 16384.0; g[i] = v[i + 4] / 131.0 * 0.0174533 - bias[i]; }}
  return true;
}}

bool startImu() {{                         // the robot is still: what the gyro shows now is its error, and gravity says how it leans
  Wire.beginTransmission(0x68); Wire.write(0x6B); Wire.write(0);
  if (Wire.endTransmission()) return false;
  delay(100);
  float a[3], g[3], sum[3], least, most;
  for (byte turn = 0; turn < 5; turn++) {{
    for (int i = 0; i < 3; i++) bias[i] = sum[i] = 0;
    least = 99; most = -99;
    for (int k = 0; k < 100; k++) {{
      if (!readImu(a, g)) return false;
      for (int i = 0; i < 3; i++) {{ sum[i] += g[i] / 100; least = min(least, g[i]); most = max(most, g[i]); }}
      delay(3);
    }}
    if (most - least < 0.3) break;
    REMOTE.println(F("Hold it still..."));
  }}
  for (int i = 0; i < 3; i++) bias[i] = sum[i];
  float ax = TC * a[0] - TS * a[1], ay = TS * a[0] + TC * a[1];
  roll_ = atan2(ay, a[2]); pitch_ = atan2(-ax, sqrt(ay * ay + a[2] * a[2])); yaw_ = 0;
  down = lost = 0;
  return true;
}}

bool posture(float *sig, float dt) {{
  float a[3], g[3];
  if (!readImu(a, g)) return false;
  float ax = TC * a[0] - TS * a[1], ay = TS * a[0] + TC * a[1];
  float gx = TC * g[0] - TS * g[1], gy = TS * g[0] + TC * g[1];
  roll_  = 0.98 * (roll_  + gx * dt) + 0.02 * atan2(ay, a[2]);
  pitch_ = 0.98 * (pitch_ + gy * dt) + 0.02 * atan2(-ax, sqrt(ay * ay + a[2] * a[2]));
  yaw_ += g[2] * dt;
  float s[6] = {{roll_, pitch_, yaw_, gx / 10, gy / 10, g[2] / 10}};
  for (int i = 0; i < 6; i++) sig[i] = constrain(s[i], -1, 1);
  return true;
}}
'''


def nums(a):
    return ", ".join(f"{float(v):.4f}" for v in a)


def steers(gait):
    """The steering part of a gait, or None if it has none or no direction worked."""
    d = gait.get("drive")
    return d if d and (d["back"] or d["side"] or d["turn"]) else None


def middles(robot):
    """The angle of every joint, in the numbers of the file, at which its servo stands in the middle of its way: the pose of the setup, in which the horns go on.
    Our own bodies are drawn in that pose, all angles 0. Somebody else's file may put 0 anywhere: there it is the middle of the joint's range."""
    mid = robot.range.mean(1)
    if isinstance(robot.source, dict):
        mid[np.abs(robot.range).max(1) < 1.58] = 0          # up to 90 degrees each way, all that a servo has
    return np.where(np.abs(mid) < 1e-3, 0, mid)


def horns(robot):
    """For somebody who would screw the horns on in the pose of the drawing: that this is wrong, and by how much. "" if the servos stand in their middle there."""
    if any(s["name"] == "from model" for s in robot.servos.values()):
        return ""
    pairs = {}
    for n, a, b in zip(robot.names, np.degrees(middles(robot)), np.degrees(robot.filed)):
        if abs(a - b) > 3:
            pairs.setdefault((round(a), round(b)), []).append(n)
    if not pairs:
        return ""
    many, some = sum(map(len, pairs.values())), [f"{x[0]} at {a} degrees, not {b}" for (a, b), x in list(pairs.items())[:4]]
    more = many - len(some)
    return (f"The horns do not go on in {'the standing pose of the file' if robot.posed else 'the pose that you drew'}: the program takes the middle of each joint's range. " + "; ".join(some) + (f"; and {more} more" if more else "")
            + ". For horns in that pose, let each range reach equally far to both sides of it.")


def horn_pose(robot):
    """All servos in the middle, the robot just above the floor: qpos for a picture."""
    m, d = robot.model, mujoco.MjData(robot.model)
    d.qpos[:] = robot.home
    d.qpos[robot.qadr] = middles(robot)
    linked(m, d.qpos)
    mujoco.mj_forward(m, d)
    d.qpos[robot.fq + 2] += .1 * robot.size - min(lowest(m, d, g) for g in range(m.ngeom) if m.geom_bodyid[g] and m.geom_rgba[g, 3])
    return d.qpos.copy()


def joint_ways(robot):
    """For the setup of the real robot: how far to move each joint out of its middle, and in words where that takes the leg.
    The servo turns 30 degrees, if its joint has so much room; behind a gear (`ratios`) the joint turns less than that."""
    m, d, mid, gear = robot.model, mujoco.MjData(robot.model), middles(robot), ratios(robot)
    d.qpos[:] = robot.home
    d.qpos[robot.qadr] = mid
    linked(m, d.qpos)
    mujoco.mj_kinematics(m, d)
    R = d.xmat[robot.root].reshape(3, 3)                    # words are the robot's own: its front, its left
    out = []
    for i, j in enumerate(robot.joint):
        lo, hi = np.degrees(robot.range[i] - mid[i])
        most = round(30 / gear[i], 1)
        deg = most if hi > most - .1 else -most if lo < .1 - most else int(round(hi if hi >= -lo else lo))
        deg = int(deg) if deg == int(deg) else float(deg)
        own = m.jnt_bodyid[j]
        moves = [g for g in range(m.ngeom) if m.geom_bodyid[g] == own or robot._under(m, m.geom_bodyid[g], own)]
        solid = [g for g in moves if g in robot.solid] or moves
        feet = [f for f in robot.feet if f[0] == own or robot._under(m, f[0], own)]
        foot = min(feet[0][2], key=lambda g: lowest(m, d, g)) if len(feet) == 1 else None
        axis, at = R.T @ d.xaxis[j], d.xanchor[j]
        place = lambda g, k: R.T @ (d.geom_xpos[g] + d.geom_xmat[g].reshape(3, 3) @ (m.geom_aabb[g][:3] + m.geom_aabb[g][3:] * k) - at)
        flat = lambda p: p - axis * (axis @ p)              # what counts is the distance from the axis
        far = max((place(g, np.array(k) - 1) for g in ([foot] if len(feet) == 1 else solid) for k in np.ndindex(3, 3, 3)), key=lambda p: np.linalg.norm(flat(p)))
        what, p = "the foot" if len(feet) == 1 else "the far end", far
        if len(feet) == 1 and m.geom_type[foot] == G.mjGEOM_BOX:
            p = place(foot, np.zeros(3))
            if np.linalg.norm(flat(p)) < .6 * np.linalg.norm(flat(far)):         # an ankle: a flat foot tilts more than it travels
                o = flat(far - p)
                k = int(np.argmax(np.abs(o[:2])))
                what, p = f"the {('front', 'left')[k] if o[k] > 0 else ('back', 'right')[k]} edge of the foot", far
        q = np.zeros(4)
        mujoco.mju_axisAngle2Quat(q, axis, math.radians(deg))
        v = np.zeros(3)
        mujoco.mju_rotVecQuat(v, p, q)
        v = v - p
        order = np.argsort(-np.abs(v))
        words = [(("back", "forward"), ("right", "left"), ("down", "up"))[k][int(v[k] > 0)] for k in order if abs(v[k]) > .4 * abs(v[order[0]])]
        out.append((deg, f"{what} goes {' and '.join(words[:2])}"))
    return out


def bus_of(robot):
    """How its servos are spoken to: pwm, feetech ... For a mix with PWM servos: pwm, and True."""
    kinds = {s.get("bus", "pwm") for s in robot.servos.values()}
    return (kinds.pop(), False) if len(kinds) == 1 else ("pwm", True)


def either(names):
    """Uno, Nano, Mega or Pico"""
    names = [x for n in names for x in n.split(", ")]
    return " or ".join([", ".join(names[:-1])] * (len(names) > 1) + names[-1:])


def pins_for(n):
    """The boards that have pins for so many servos: name -> pins."""
    return {k: p for k, (_, p) in PINS.items() if len(p) >= n}


def board_for(robot, asked=None):
    """What drives the servos: `pins` of the board itself or a `pca9685` servo board. None: servos on a bus, which need neither."""
    if bus_of(robot)[0] != "pwm":
        return None
    if asked == "pins" and not pins_for(robot.nu):
        raise Problem(f"--board pins: no board that itwalks knows has pins for {robot.nu} servos (a Mega: {len(PINS['Mega'][1])}). Use --board pca9685")
    return asked or ("pins" if robot.nu <= 8 else "pca9685")


def ratios(robot):
    """How many times further a servo turns than its joint, for servos that sit behind a gear (`gear`: [ratio, efficiency], from --servos)."""
    return np.array([float((robot.servos[n].get("gear") or [1])[0]) for n in robot.names])


def one_leg(robot):
    """The servos are switched on leg by leg: after so many joints a leg ends."""
    def limb(j):
        b = robot.model.jnt_bodyid[j]
        while robot.model.body_parentid[b] not in (0, robot.root):
            b = robot.model.body_parentid[b]
        return b
    own = [limb(j) for j in robot.joint]
    return [i for i in range(1, robot.nu + 1) if i == robot.nu or own[i] != own[i - 1]]


def sketch(robot, gait, board="pca9685", phone="", button=""):
    """The program for the board. It is played back against controller.py first: a program that does something else is not handed out.
    phone: the password of its own WiFi, for an ESP32; it then needs `phone_file` beside it. button: a pin."""
    text = with_remote(sketch_text(robot, gait, board), robot, board, phone, button)
    same_walk(text, robot, gait)
    return text


# Pins that a button cannot have, for each board of PINS: serial port, battery (A0), strapping, no pull-up inside; then those of a motion sensor or a servo board
BUSY = {"Uno, Nano": ({0, 1, 13, "A0", *range(20, 99), "A6", "A7"}, {"A4", "A5"}), "Mega": ({0, 1, 13, "A0", *range(54, 99)}, {20, 21}),
        "ESP32": ({0, 1, 2, 3, *range(5, 13), 15, 20, 24, *range(28, 32), *range(34, 99), *(f"A{i}" for i in range(20))}, {21, 22}),
        "Pico": ({*range(23, 99), "A0", "A3", "A4", "A5", *(f"A{i}" for i in range(6, 20))}, {4, 5})}


def button_pin(robot, board, text, phone=False, imu=False):
    """A pin for --button, as the sketch writes it, and the boards on which it is not free: {board: why}."""
    m = re.fullmatch(r"(?i)\s*(?:gpio|gp|d|pin)?\s*(\d{1,2})\s*|\s*(a\d{1,2})\s*", str(text))
    if not m:
        raise Problem(f'--button {text}: name one pin, like 4 or A1')
    pin, no, pins = int(m[1]) if m[1] else m[2].upper(), {}, board_for(robot, board) == "pins"
    for k, (_, servos) in PINS.items():
        if phone and k != "ESP32" or pins and len(servos) < robot.nu:
            continue
        if pins and pin in servos[:robot.nu]:
            no[k] = f"it moves {robot.names[servos.index(pin)]}"
        elif pin in BUSY[k][0] or pin in BUSY[k][1] and (imu or not pins):
            no[k] = "the board needs it for something else"
        else:
            no[k] = ""
    if all(no.values()):
        k = "ESP32" if phone else next(iter(no))
        free = [str(p) for p in PINS[k][1][robot.nu if pins else 0:] if p not in BUSY[k][0] | BUSY[k][1]]
        raise Problem(f"--button {text}: that pin is not free on {'an ESP32' if phone else 'any of the boards'}. " + (f"Free on {'an ' if k == 'ESP32' else 'a '}{k}: {', '.join(free[:6])}" if free else "With --board pca9685 there are many"))
    return pin, {k: v for k, v in no.items() if v}


BUTTON = """
// THE BUTTON, between BUTTON_PIN and ground, no resistor. A press: it walks for BUTTON_WALK. A press while it walks: it stops.
// A press after a fall or after o: it gets up, if a setup is saved. Put it on its feet first.
void button() {                    // called 50 times a second
  static byte seen = 0;            // the last readings: three alike in a row count, so a contact that bounces is one press
  static bool down = true, riding = false;      // held since it got power: not a press
  static unsigned long since = 0;
  seen = seen << 1 | (digitalRead(BUTTON_PIN) == LOW);
  if (down && !(seen & 7)) down = false;
  else if (!down && (seen & 7) == 7) {
    down = true;
    if (mode == LIMP) { if (load()) standUp(); else say("Button: no setup is saved yet. c: setup"); }
    else if (mode == STANDING && want[3]) { halt(); say("Button: stop."); }
    else if (mode == STANDING) { heard = millis() - 1000; driveKey('w'); riding = want[3]; since = millis(); }
  }
  if (!riding) return;
  if (mode != STANDING || !want[3]) riding = false;         // something else stopped it
  else if (millis() - since > BUTTON_WALK) { halt(); riding = false; }
  else heard = millis();           // a press needs no second command
}
"""


def remote_fits(robot, board, phone, button, imu):
    """Problem if --phone or --button cannot work with this robot, before it learns to walk for minutes."""
    pins, bus = board == "pins", bus_of(robot)[0]
    if (phone or button) and (bus not in DRIVERS or any(s["name"] == "from model" for s in robot.servos.values())):
        raise Problem("--phone and --button belong to the program for the board, and itwalks has none for these servos")
    if phone and bus == "dynamixel":
        raise Problem("--phone needs an ESP32, and the sketch for DYNAMIXEL servos runs on an OpenRB-150")
    if phone and pins and robot.nu > len(PINS["ESP32"][1]):
        raise Problem(f"--phone needs an ESP32, and that has pins for {len(PINS['ESP32'][1])} servos, not for {robot.nu}. Use --board pca9685")
    if button:
        button_pin(robot, board, button, bool(phone), imu)


def with_remote(text, robot, board, phone="", button=""):
    """Adds the phone and the button to a sketch. Without them it stays as it is, to the byte."""
    def put(old, new):
        nonlocal text
        if text.count(old) != 1:
            raise RuntimeError(f"the sketch has no single place for the remote control: {old!r}")
        text = text.replace(old, new)
    if not phone and not button:
        return text
    imu, pins, step = "readImu" in text, board_for(robot, board) == "pins", "  while (REMOTE.available()) if (mode == SETTING)"
    remote, setup_, head = next(x for x in text.splitlines(True) if x.startswith("#define REMOTE ")), "void setup() {\n  REMOTE.begin(9600);\n", "//\n// REMOTE CONTROL: "
    remote_fits(robot, "pins" if pins else board, phone, button, imu)
    if phone:
        wires = [] if pins and not imu else [f"SDA to pin 21, SCL to pin 22, 3.3 V (not 5 V) to {'VCC of the servo board' if not pins else 'the motion sensor'}, ground to ground"]
        put(head, f"""//
// PHONE: this one is for an ESP32 (the usual board: DevKit with a WROOM-32 module). It opens its own WiFi: name and password below.
// Join it with the phone, stay connected when the phone says that there is no internet, and open http://192.168.4.1
// If the page does not open, switch off mobile data. It walks as long as a finger holds a button, and stops about 2 s after the phone is gone.
// Only one phone should drive; STOP works from every one. NOT YET TRIED ON A REAL ESP32, only on a computer with stand-ins.
{''.join(f'// Wiring on this board: {w}.' + chr(10) for w in wires)}// Feed the board from a regulator of its own: WiFi pulls up to half an ampere for moments, and a dip restarts it.
""" + head)
        ssid = re.sub(r"[^A-Za-z0-9 _.-]", "-", robot.name)[:32].strip(" -") or "robot"
        put(remote, f"""#define PHONE 1                    // 1: the ESP32 opens a WiFi with a page to steer from. 0: only the serial port
const char WIFI_NAME[] = "{ssid}";
const char WIFI_PASSWORD[] = "{phone}";      // made at random for this robot. Before you give this file away, write another one, at least 8 characters
#if PHONE && !defined(ESP32)
#error "The phone needs an ESP32. For another board write 0 behind PHONE."
#elif PHONE
#include "phone.h"                 // lies beside this file. The Serial Monitor works as before
#define REMOTE phone
#else
{remote}#endif
""")
        text = re.sub(r"// Boards: .*?(, plus|\.\n)", r"// Board: an ESP32\1", text, count=1)
        put("Example: BATTERY_PIN = A0.", "With WiFi on only the pins 32 to 39 can measure: BATTERY_PIN = 34.")
        put(step, """#if PHONE
  if (phone.stopped()) { halt(); heard = millis() - 1000; }      // before every letter that waits
  phone.tell(mode == SETTING ? 'c' : mode == LIMP ? 'o' : low ? 'b' : want[3] ? 'w' : 's', BATTERY_PIN < 0 ? 0 : analogRead(BATTERY_PIN) * ADC_STEP * DIVIDER);
#endif
""" + step)
    if button:
        pin, no = button_pin(robot, board, button, bool(phone), imu)
        put(head, f"""//
// BUTTON on pin {pin}: a press, and it walks for some seconds; a press while it walks, and it stops. See BUTTON_PIN.
""" + head)
        stops = "".join(f'#if {PINS[k][0]}\n#error "Pin {pin} is not free on this board: {why}. Write another one behind BUTTON_PIN and delete this line."\n#endif\n' for k, why in no.items())
        put("const unsigned long STOP_AFTER", f"{stops}const int BUTTON_PIN = {pin};\nconst unsigned long BUTTON_WALK = 10000;   // ms that a press lasts\nconst unsigned long STOP_AFTER")
        put(setup_, BUTTON.lstrip("\n") + "\n" + setup_ + "  pinMode(BUTTON_PIN, INPUT_PULLUP);\n")
        if phone:
            put('{ halt(); say("Button: stop."); }', """{
      halt(); say("Button: stop.");
#if PHONE
      phone.stop();                // a finger that holds Forward has to press again
#endif
    }""")
        last = "  if (mode != STANDING) return;\n  checkBattery();\n"
        put(last, "  button();\n" + last)
        if pin == 2:
            text = text.replace("const int CLOCK_PIN = 2;", "const int CLOCK_PIN = 3;")
    return text


ARROWS = dict(w="M12 20V5M5 11l7-7 7 7", s="M12 4v15M5 13l7 7 7-7", q="M20 12H5M11 5l-7 7 7 7", e="M4 12h15M13 5l7 7-7 7", a="M8 4L3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3", d="M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h3")


def phone_file(robot, gait):
    """phone.h, which lies beside a sketch with --phone: the WiFi and its page, with buttons for what this robot has learned."""
    can = steers(gait) or dict(back=0, side=0, turn=0)
    pad = [("a", "Turn left", can["turn"]), ("w", "Forward", 1), ("d", "Turn right", can["turn"]), ("q", "Step left", can["side"]), ("s", "Back", can["back"]), ("e", "Step right", can["side"])]
    wide = not can["turn"] and not can["side"]                       # forward and back alone take the whole width
    buttons = "".join((f'<button data-h={k}{" class=wide" * wide}><svg viewBox="0 0 24 24" aria-hidden=true><path d="{ARROWS[k]}"/></svg>{word}</button>' if on else "" if wide else "<span></span>")
                      for k, word, on in (pad if can["side"] or can["back"] else pad[:3]))
    text = (HERE / "phone.h").read_text(encoding="utf-8")
    for k, v in dict(NAME=" ".join(robot.name.split()), TITLE=html.escape(robot.name), PAD=buttons, DRIVE="".join(k for k, _, on in pad if on)).items():
        text = text.replace(f"@@{k}@@", v)
    return text


def password():
    """For the WiFi of one robot: easy to type on a phone, without letters that look alike."""
    return "-".join("".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(4)) for _ in range(3))


def sketch_text(robot, gait, board="pca9685"):
    n, dr, mid, ratio_ = robot.nu, steers(gait), middles(robot), ratios(robot)
    fb = np.array(gait["fb"]) * ratio_[:, None]
    imu = bool(fb.any())
    boards = (n + 15) // 16
    yaw = math.atan2(robot.R0[1, 0], robot.R0[0, 0])
    kind, mixed = bus_of(robot)
    if kind not in DRIVERS:
        raise Problem(f"no Arduino sketch for {robot.servos[robot.names[0]]['name']}: itwalks cannot speak its bus")
    pins = board_for(robot, board) == "pins"
    header, note, driver = DRIVERS["pins" if pins else kind]
    lo, hi = np.clip((robot.range - mid[:, None]) * ratio_[:, None], -math.pi, math.pi).T        # from here on in angles of the servo, from its middle
    widest = max(np.abs([lo, hi]).max(), .1)
    us = 600 if widest < 1.41 else 500                      # 81 degrees each way, or all that a servo has
    fill = dict(boards=boards, channels="Joint number i goes to channel i." if boards < 2 else "Joints 0 to 15 go to channels 0 to 15 of the first board, joint 16 to channel 0 of the second, and so on.", s="s" * (boards > 1), imu=", and an MPU6050 motion sensor" if imu else "", us_min=us, us_max=3000 - us,
                clocks=", ".join(["25.0e6"] * boards), init=", ".join(f"Adafruit_PWMServoDriver(0x{0x40 + b:02x})" for b in range(boards)),
                fits=either(pins_for(n)),
                pins="".join(f"#{'el' if i else ''}if {test}      // {k}\nconst byte PINS[] = {{{', '.join(map(str, p))}}};\n" for i, (k, (test, p)) in enumerate(PINS.items())))
    note = note.format(**fill) + ("\n// WARNING: this robot mixes PWM and serial-bus servos. Only the PWM ones can work with this sketch." if mixed else "")
    if mid.any():
        note += "\n// The middle of each servo, in the angles of robot.xml: " + ", ".join(f"{x} {math.degrees(v):.0f}" for x, v in zip((re.sub(r"[^\w.-]", "_", x) for x in robot.names), mid)) + " degrees."
    can = dict(back=0, side=0, turn=0) if not dr else dr
    keys, case = [("w", "forward")], [("w", "want[0] = 1; want[1] = 0;")]
    if can["back"]:
        keys, case = keys + [("s", "back")], case + [("s", f"want[0] = {-can['back']:g}; want[1] = 0;")]
    if can["turn"]:
        keys += [("a", "turn left on the spot"), ("d", "turn right on the spot")]
        case += [("a", "want[2] = 1; want[1] = 0;"), ("d", "want[2] = -1; want[1] = 0;")]
    if can["side"]:
        keys += [("q", "step left"), ("e", "step right")]
        case += [("q", "want[0] = want[2] = 0; want[1] = 1;"), ("e", "want[0] = want[2] = 0; want[1] = -1;")]
    keys.append(("x", "stop and stand"))
    text = "".join(f"//   {k}  {v}\n" for k, v in keys)
    if can["turn"]:
        text += "// Letters sent together add up: wa walks forward in a curve to the left" + (", sd goes back and turns right.\n" if can["back"] else ".\n")
    missing = [v for k, v in (("back", "go backwards"), ("turn", "turn"), ("side", "step sideways")) if not can[k]]
    if missing:
        text += f"// This robot did not learn to {' or '.join(missing)}.\n" if "drive" in gait else "// This gait was made without steering.\n"
    # the tables become whole numbers of two bytes: half the flash, and an Uno adds them up many times faster than floats
    waves = np.array([[gait[k] for k in WAVES]] + (dr["waves"] if dr else [])) * ratio_
    home = (robot.home[robot.qadr] - mid) * ratio_
    top = max(np.abs(waves).max(), np.abs(home).max(), np.abs([lo, hi]).max())
    unit = next(u for u in (1e-4, 2e-4, 5e-4, 1e-3, 1e-2) if top / u < 32767)
    whole = lambda a, u=unit: ", ".join(str(int(round(float(v) / u))) for v in a)
    names = [re.sub(r"[^\w.-]", "_", x) for x in robot.names]
    legs = one_leg(robot)
    ways, said = joint_ways(robot), {}
    for i, (_, words) in enumerate(ways):
        said.setdefault(words, []).append(i)
    volts = {s.get("volts") for s in robot.servos.values()} - {None}
    fed, cells = named_supply(robot.supply), cells_for(max(volts)) if volts else 2
    ratio = divider(fed["full"] if fed else 4.2 * cells)
    low = (3.3 * cells, f"{cells} lithium cells at 3.3 V each") if not fed else (fed["low"], f"{fed['name']}" + (f", {fed['each']} V for each cell" if fed["cells"] > 1 else "")) if fed["cells"] else (
        0.0, f"{fed['name']}: " + ("it switches itself off" if fed["kind"] == "powerbank" else "it does not run empty"))
    where = " ".join([robot.name, *names]) + "".join(f" {v:.2f}" for v in mid if v)             # a setup of another robot, or made with other middles, is worth nothing
    ident = zlib.crc32(where.encode()) % 65521 + 1
    includes, wire = f"#include <Wire.h>\n#include <{header}>\n", "  Wire.begin();\n#ifdef WIRE_HAS_TIMEOUT\n  Wire.setWireTimeout(3000, true);     // a loose wire must not freeze the legs\n#endif\n"
    if pins:
        includes = "#include <Wire.h>\n" * imu + """#if defined(ARDUINO_ARCH_RP2040) || defined(ARDUINO_ARCH_MBED_RP2040)
#include "hardware/pwm.h"
#include "hardware/clocks.h"
#elif !defined(ESP32)
#include <Servo.h>
#endif
"""
        wire *= imu
    return SKETCH.format(
        name=robot.name, n=n, freq=gait["freq"], includes=includes, wire=wire, note=note, place=' REMOTE.print(F("  pin ")); REMOTE.print(PINS[i]);' if pins else "",
        middle="the pose of the drawing" if not mid.any() else "the angles above, not the standing pose", driver=driver.format(**fill), names=" ".join(names),
        keys=text, letters="".join(k for k, _ in keys), cases="".join(f"  if (c == '{k}') {{ {v} }}\n" for k, v in case),
        home=whole(home), lo=whole(lo), hi=whole(hi), unit=unit, tests=", ".join(str(int(round(a * k))) for (a, _), k in zip(ways, ratio_)),
        turned="abs((int8_t)pgm_read_byte(&TEST[pick]))" if (ratio_ == 1).all() else "lround(abs((int8_t)pgm_read_byte(&TEST[pick])) / GEAR[pick])",
        tested="joint" if (ratio_ == 1).all() else "servo; its joint turns less, by its gear:\nconst float GEAR[N] = {" + ", ".join(f"{k:g}" for k in ratio_) + "};      // turns of the servo for one turn of the joint", legs=", ".join(map(str, legs)),
        ways="".join("".join(f"    case {i}:" for i in who) + f' REMOTE.print(F("{words}")); break;\n' for words, who in said.items()),
        blocks=len(waves), blocks_note=" Then what the stick adds to it: forward (counted from full speed), side, turn." if dr else "",
        gait="".join(" {\n" + "".join("  {" + whole(r) + "},\n" for r in W) + " },\n" for W in waves),
        id=ident, dirs=", ".join(["1"] * n), trims=", ".join(["0"] * n), cells=low[1], low=low[0], ratio=ratio, r1=10 * (ratio - 1),
        fall_help=", after a fall (FALLEN: the servos let go)" if imu else "",
        clock_help="      k  measure the clock (see PWM_CLOCK)" if kind == "pwm" and not pins else "",
        clock_key="    case 'k': measureClock(pick); return;\n" if kind == "pwm" and not pins else "",
        stick="  float e[1] = {1};\n" if not dr else
              "  float e[4] = {1, now_[0] - 1, now_[1], now_[2] * (1 - 0.6f * fabs(now_[0]))};   // turns less sharply while it also walks\n",
        imu_const=IMU_CODE.format(gain=", ".join("{" + whole(np.clip(r, -32, 32), 1e-3) + "}" for r in fb), c=math.cos(yaw), s=math.sin(yaw)) if imu else "",
        imu_use="    for (int k = 0; k < 6; k++) u[i] += table(&GAIN[i][k]) * 0.001 * sig[k];\n" if imu else "",
        imu_start="  if (!startImu()) { letGo(); say(\"No motion sensor. Check its wires.\"); return; }\n" if imu else "",
        imu_loop="" if not imu else """  float sig[6] = {0, 0, 0, 0, 0, 0};
  if (posture(sig, 0.02)) lost = 0;
  else if (++lost > 10) { letGo(); say("Motion sensor lost: servos off."); return; }
  down = fabs(roll_) > FALLEN || fabs(pitch_) > FALLEN ? down + 1 : 0;
  if (down > 10) { letGo(); say("Fell: servos off. Put it on its feet and send g."); return; }
""" + ("  if (!walked || fabs(e[3]) > 0.02) yaw_ = sig[2] = 0;     // while it turns, any heading is the right one\n" if dr else "  if (!walked) yaw_ = sig[2] = 0;\n"))


def replay(text, stick, signals=None):
    """What the servos get from a sketch: its own numbers, computed as its loop() does, with the same rounding and the same limits.
    stick: per step what the letters set (forward, side, turn, go). signals: per step the posture. Returns angles from the servo's middle, in radians, read off the pulses."""
    def numbers(name):
        m = re.search(rf"\b{name}(?:\[\w*\])+ (?:PROGMEM +)?= *(\{{.*?\}});", text, re.S)
        return np.array(json.loads(re.sub(r",\s*\]", "]", m[1].replace("{", "[").replace("}", "]"))), np.int16).astype(np.int64)
    number = lambda name: float(re.search(rf"\b{name} = ([-0-9.e]+)", text)[1])
    home, lo, hi, G_ = (numbers(k) for k in ("HOME_", "LOW_", "HIGH_", "GAIT"))
    unit, freq, gain = number("UNIT"), number("FREQ"), numbers("GAIN") if "GAIN[N]" in text else None
    now, walked, tick, yaw_ref, out = np.array([1.0, 0, 0, 0]), False, 0, 0.0, []
    for k, want in enumerate(np.asarray(stick, float)):
        if want[3] and not walked:
            walked, tick, now[3] = True, 0, 1
        if walked:
            now += np.clip(want - now, -.05, .05)
        t = tick * .02
        tick += walked
        a = 2 * math.pi * math.fmod(freq * t, 1.0)
        ramp = min(t / .4, 1) * now[3]
        e = np.array([1, now[0] - 1, now[1], now[2] * (1 - .6 * abs(now[0]))])[:len(G_)]
        wave = np.array([1, math.sin(a), math.cos(a), math.sin(2 * a), math.cos(2 * a)])
        mix = np.round(8192 * ramp * np.outer(e, wave)).astype(np.int64).astype(np.int16).astype(np.int64)
        u = (home + np.tensordot(mix, G_, 2).astype(np.int32) / 8192) * unit
        if gain is not None and signals is not None:
            sg = np.array(signals[k], float)
            if not walked or len(e) > 1 and abs(e[3]) > .02:
                yaw_ref = sg[2]
            sg[2] -= yaw_ref
            u = u + gain @ np.clip(sg, -1, 1) * .001
        out.append(np.clip(u, lo * unit, hi * unit))
    u = np.array(out)
    if "US_PER_RAD" in text:
        us = np.clip(1500 + u * number("US_PER_RAD"), number("PULSE_MIN"), number("PULSE_MAX"))
        us = np.round(us / 4.88) * 4.88 if "PWM_CLOCK" in text else np.round(us)          # a PCA9685 cuts 20 ms into 4096 pieces
        return (us - 1500) * math.pi / 2000
    if "SMS_STS" in text:
        return (np.trunc(np.clip(2048 + u * 651.9, 0, 4095)) - 2048) * 2 * math.pi / 4096
    return np.radians(np.clip(180 + np.degrees(u), 0, 360) - 180)


def same_walk(text, robot, gait):
    """Play the sketch and controller.py through the same walk, with every command the robot knows. Problem if they part."""
    code, dr = types.ModuleType("controller"), steers(gait)
    exec(controller(robot, gait), code.__dict__)
    can = dr or dict(back=0, side=0, turn=0)
    turns = [(0, 0, 0, 0), (0, 0, 1, 1), (0, 0, -1, 1), (1, 0, 1, 1)] if can["turn"] else []
    plan = [((0, 0, 0, 0), 10), ((1, 0, 0, 1), max(150, int(100 / gait["freq"]))), ((0, 0, 0, 0), 40), ((1, 0, 0, 1), 60), *((x, 50) for x in turns),
            *((x, 50) for x in ([(-can["back"], 0, 0, 1)] if can["back"] else []) + ([(0, 1, 0, 1), (0, -1, 0, 1)] if can["side"] else [])), ((0, 0, 0, 0), 40)]
    stick = np.concatenate([np.tile(np.array(x, float), (k, 1)) for x, k in plan])
    t = np.arange(len(stick)) * CTRL_DT
    # a body that sways and turns: roll, pitch, heading and the rates, as the controller reads them out of qpos and qvel and the sketch out of its sensor
    x = np.maximum(t - 10 * CTRL_DT, 0)
    roll, pitch, yaw = .2 * np.sin(5 * x), .15 * np.sin(4 * x), .1 * np.sin(3 * x)
    rates = np.stack([np.cos(5 * x), .6 * np.cos(4 * x), .3 * np.cos(3 * x)], 1)
    c, s = robot.R0[0, 0], robot.R0[1, 0]
    c, s = c / math.hypot(c, s), s / math.hypot(c, s)
    qpos, qvel = np.zeros((len(t), robot.model.nq)), np.zeros((len(t), robot.model.nv))
    half = lambda a, axis: np.stack([np.cos(a / 2), *(np.sin(a / 2) * (axis == i) for i in range(3))], 1)
    times = lambda p, q: np.stack([p[:, 0] * q[:, 0] - (p[:, 1:] * q[:, 1:]).sum(1), *(p[:, :1] * q[:, 1:] + q[:, :1] * p[:, 1:] + np.cross(p[:, 1:], q[:, 1:])).T], 1)
    qpos[:, robot.fq + 3:robot.fq + 7] = times(times(times(half(yaw, 2), half(pitch, 1)), half(roll, 0)), half(np.full(len(t), math.atan2(s, c)), 2))
    qvel[:, robot.fv + 3:robot.fv + 6] = np.stack([c * rates[:, 0] + s * rates[:, 1], c * rates[:, 1] - s * rates[:, 0], rates[:, 2]], 1)
    want = []
    for k, x in enumerate(stick):
        on = x[:3] * x[3]
        u = code.act(t[k], qpos[k], qvel[k], **{a: v for a, v in zip(("forward", "side", "turn"), on) if a == "forward" or can[a]})
        want.append([u[n] for n in robot.names])
    want, mid, ratio = np.array(want), middles(robot), ratios(robot)
    got = replay(text, stick, np.column_stack([roll, pitch, yaw, rates / 10])) / ratio + mid
    # how far the walk turns each servo away from its middle, against what it has
    has, reach = 180 if bus_of(robot)[0] != "pwm" else 90, np.degrees(np.abs((want - mid) * ratio)).max(0)
    if reach.max() > has + .5:
        j = int(np.argmax(reach))
        raise Problem(f"the walk turns the servo of {robot.names[j]} up to {reach[j]:.0f} degrees away from its middle, and it has {has} each way. The middle is the middle of the joint's range, "
                      f"{math.degrees(mid[j]):.0f} degrees: give the joint a range of at most {2 * has / ratio[j]:.0f} degrees that lies around the walk, and run walk again")
    off = np.degrees(np.abs(got - want))
    j = int(np.argmax(off.max(0)))
    if np.median(off) > 1 or off.max() > 4:
        raise Problem(f"played back, it does not do what controller.py does: {np.median(off):.1f} degrees apart in the median, {off.max():.1f} at worst, at {robot.names[j]}. Please report this with your robot file")
    return float(np.median(off)), float(off.max())


def controller(robot, gait):
    r = lambda a: json.dumps(np.round(np.array(a, float), 5).tolist())
    dr = steers(gait)
    if dr:
        cannot = [v for k, v in (("back", "go backwards"), ("side", "step sideways"), ("turn", "turn")) if not dr[k]]
        can = f"This robot did not learn to {' or '.join(cannot)}." if cannot else "It learned all of these."
    else:
        can = "This robot only walks forward and stops."
    more = [k for k in ("side", "turn") if dr and dr[k]]       # act() takes only what the robot can do: `exam` tests turning by the name
    back = float(dr["back"]) if dr else 0.0
    return CONTROLLER.format(name=robot.name, freq=round(gait["freq"], 5), home=r(robot.home[robot.qadr]), gait=r([gait[k] for k in WAVES]),
                             lo=r(robot.range[:, 0]), hi=r(robot.range[:, 1]), names=json.dumps(robot.names, ensure_ascii=False),
                             steer=f"np.array({r(dr['waves'])})" if dr else None, back=back, can=can,
                             takes=", ".join(["forward=1", *(f"{k}=0" for k in more)]), passes=", ".join(["forward", *(f"{k}={k}" for k in more)]),
                             asked=", ".join(["forward > 0" if not back else "forward", *more]) + "," * (not more),
                             reads="uses the tilt and the turning rates in them" if np.any(gait["fb"]) else "does not read them",
                             fb=r(gait["fb"]), qadr=int(robot.fq), vadr=int(robot.fv), yaw=round(math.atan2(robot.R0[1, 0], robot.R0[0, 0]), 5))


def export_xml(robot, path):
    s = robot.spec
    if not list(s.keys):
        for a in s.actuators:
            lo, hi = robot.range[robot.names.index(a.target)]
            a.ctrllimited, a.ctrlrange = 1, [lo, hi]
        s.add_key(name="home", qpos=robot.home, ctrl=robot.home[robot.qadr])
        s.compile()
    xml = s.to_xml()
    if s.meshes:                                                 # changed in the text: with other paths in the spec MuJoCo would look for the drawings there, beside the old file
        base = Path(robot.source).resolve().parent if not isinstance(robot.source, dict) else Path(".")
        d, here, root = base / (s.meshdir or "."), Path(path).parent / "mesh", ET.fromstring(xml)
        used = {d / x.file for x in s.meshes if x.file}          # the drawings come along, so that the folder can be sent to somebody and names no place on this computer
        there = all(f.is_file() for f in used)
        if there:
            here.mkdir(parents=True, exist_ok=True)
            names = {f: f.name if sum(g.name == f.name for g in used) == 1 else f"{k}-{f.name}" for k, f in enumerate(sorted(used))}
            for f, n in names.items():
                if f.resolve() != (here / n).resolve():
                    shutil.copyfile(f, here / n)
            for x in root.iter("mesh"):
                if x.get("file"):
                    x.set("file", names[d / x.get("file")])
        root.find("compiler").set("meshdir", "mesh" if there else str(d))
        xml = ET.tostring(root, encoding="unicode")
    head, rest = xml.split("\n", 1)
    Path(path).write_text(head + """
  <!-- Written by itwalks. How a servo is modelled: actuator forcerange = stall torque; joint damping = stall torque / no-load speed,
       so the torque that reaches the leg falls with speed and is zero at the no-load speed. -->
""" + rest, encoding="utf-8")


REPORT = '''# {name}: {verdict}

{lead}

| | |
|---|---|
| Speed | {speed:.2f} m/s ({distance_10s:.2f} m in 10 s; with all faults at once typically {typical:.2f} m) |
| Weight, joints | {mass:.2f} kg, {joints} servos ({servos}) |
| Learned in | {seconds_to_learn:.0f} s, {walks_tried} walks tried |
{exam}| Finer physics | {fine:.2f} m in 10 s{finefell} |
| Loose gears | {play} |
| Shove it survives | {push} |
| Sensor | {sensor} |
| Steers | {steers} |

All faults at once means: friction 0.5-1.2, part masses ±20%, servos at {weak} of their strength, 0-40 ms delay, {loose:g} degrees of play in every gear, sensor noise,
a crooked start and a nudge of 0.2 m/s from a random side, all in the same world.
The heat of the servos is an estimate: {inertia}.

{problems}{notes}
{feeding}## Files

- `robot.html`: the walk in 3D, one file, opens in any browser
{video}{ino}- `parts.md`: {buy}
- `robot.xml` and `controller.py`: the same in MuJoCo and numpy
- `gait.json`, `result.json`: all the numbers

This is a simulation. Loose gears, delay, weak motors and slippery floors are tested, but parts do not bend and cables do not drag,
and a servo can be worse than its label in more ways than these. A robot that fails here will very likely fail on the bench; one that walks here has earned a prototype, not a guarantee.
'''


def bought(s):
    """The name that a servo has in the shop: without the gear that --servos put behind it."""
    return re.sub(r" [\d.]+:1$", "", s["name"]) if s.get("gear") else s["name"]


def servo_test_steps(robot, res, ino=""):
    """The ten-minute test of one servo, with the weights for this robot, for parts.md. ino: the program that moves it."""
    kinds = {}
    for n in robot.names:
        kinds.setdefault(bought(robot.servos[n]), []).append(n)
    rows, example = [], ""
    for name, joints in kinds.items():
        s = robot.servos[joints[0]]
        k = math.prod(s.get("gear") or [1])                                                 # it is tested without its gear
        listed = moves(not given(s) and SERVOS.get(name) or dict(torque=s.get("listed", s["torque"]) / k))   # the weights to try do not depend on the test
        arm = next((c for c in (4, 5, 6, 8, 10, 12, 15, 20, 25) if listed / 9.81 / c * 1e5 <= 1600), 25)      # a weight that a kitchen scale and a string can take
        grams = lambda torque: f"{int(float(f'{torque / 9.81 / arm * 1e5:.2g}'))} g"
        load = max((res.get("load", {}).get(j, 0) * s["torque"] / k for j in joints), default=0)
        down = (res.get("copies") or {}).get("works_down_to") or 1                    # weaker than this it fell or got too hot in the exam
        rows.append(f"| {name} | {arm} cm | {grams(listed)} | {grams(down * moves(s) / k)} | {grams(load) if load else 'see `report.md`'} |")
        example = example or f"{grams(.7 * listed)} at {arm} cm"
    deg = round(abs(joint_ways(robot)[0][0]) * ratios(robot)[0])                             # of the servo itself: it is tested without its gear
    return ["## Test one servo first (ten minutes)", "",
            "Listings are often kinder than the servo, and copies can have half the torque. A stick, a clamp, a bottle of water and a kitchen scale tell you.", "",
            "| Servo | Arm | It should lift | Enough for this robot | Must hold for ten minutes |", "|---|---|---|---|---|", *rows, "",
            "1. Screw a light, stiff stick to the horn and mark the arm length on it, measured from the middle of the shaft.",
            "2. Clamp the servo to the edge of a table, shaft level. Use the supply and the voltage that the robot will get, plug only this servo into place 0 of the wiring table (the first joint)"
            + (f", upload `{ino}` with the Arduino IDE, open its Serial Monitor (9600 baud)" if ino else "") + " and send `c`. "
            "Now put the horn on so that the stick points away from the table, a little below level.",
            f"3. Hang the bottle at the mark and send `t`: the servo moves {deg} degrees up and comes back. If it goes down, send `f`. Begin with half the weight of the third column and add water until it no longer comes up past level. "
            "Do not let it push against a weight it cannot lift for more than a second or two, and let it cool in between.",
            "4. Weigh the bottle: the heaviest that it still lifted counts. If that is less than the fourth column, do not buy more of this servo.",
            f"5. Give your own result to itwalks, for example " + (f"`walk robot.json --servo-test \"{example}\"`, or `\"servo_test\": \"{example}\"` in `robot.json`" if isinstance(robot.source, dict) else
                                                                   f"`walk {shlex.quote(harmless(Path(robot.source).stem, 60) + Path(robot.source).suffix)} --servo {shlex.quote(next(iter(kinds)))} --servo-test \"{example}\"`") + ". It then computes with your servo instead of our table.",
            "6. Hang on the weight of the last column, stick level, for ten minutes. Warm is fine; too hot to touch means that this servo will not last in this robot.", ""]


def fuse_for(amps):
    return next((f for f in (2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100) if f >= 1.5 * amps), 150)


def to_feed(got, p, capacitor):
    """The rows of parts.md for the supply that was named (`named_supply`): that one, and what it needs. p: `power_plan`, None for a mix of servos."""
    b, n, cells = got["between"], got["cells"], got["kind"] in ("alkaline", "nimh") and got["size"] in ("AA", "AAA")
    top = p and (max(p["peak"], p["peak_range"][1]) if got["straight"] else max(p["peak"], p["peak_range"][1]) * p["volts"] / .85 / max(got["empty"], 1))
    rows = [(got["name"][:1].upper() + got["name"][1:], 1, "as you named it" + (f"; at the hardest moment it has to give about {top:.0f} A" if p else ""))]
    if cells:
        rows += [(f"Holder for {n} {got['size']} cells", 1, "with firm contacts and thick leads: thin springs cost volts")]
    if not got["straight"]:
        rows += [(POWER["between"][b["kind"]]["name"][:1].upper() + POWER["between"][b["kind"]]["name"][1:], b["count"], (f"{b['volts']:g} V out" if b["volts"] else f"set to {p['volts']:g} V" if p else "set to the volts of the servos")
                  + (f", {b['amps']:g} A, as you named it" if b["amps"] else "") + (f"; the servos ask for up to {p['regulator']:g} A for long" if p else ""))]
    rows += [("Fuse and switch", "1 each", (f"about {fuse_for(top):g} A" if p else "about one and a half times the amps you measure at the hardest moment") + f", in the plus wire, close to the {'battery' if n else 'supply'}"),
             ("Capacitor", *capacitor)]
    if got["lithium"]:
        rows += [("Low-voltage alarm and a charger for " + ("LiFe" if got["kind"] == "life" else "lithium") + " cells", "1 each", "an empty pack is a ruined pack")]
    elif got["kind"] in ("nimh", "nicd"):
        rows += [("Charger for " + ("NiCd" if got["kind"] == "nicd" else "NiMH") + " cells", 1, "not one for lithium")]
    if n:
        rows += [(f"Resistors {10 * divider(got['full']) - 10} kOhm and 10 kOhm", "optional", "so that the sketch notices a low battery, see Wiring")]
    return rows


def ino_of(robot):
    """The program for the board, seen from the folder of `walk`."""
    name = re.sub(r"[^A-Za-z0-9_-]", "_", robot.name)
    return f"arduino/{name}/{name}.ino"


def parts(robot, gait, res, board="pca9685", no_sketch="", phone=False, button=""):
    """parts.md: what to buy, which servo goes where, how it is wired. For somebody else's body only what the walk and its program need: the rest is in their design.
    board: as for `sketch`. no_sketch: why there is no program. phone, button: what its remote control needs."""
    sv = {n: robot.servos[n] for n in robot.names}
    if any(s.get("name") == "from model" for s in sv.values()):
        return f"# Parts for {robot.name}\n\nThis robot came with its own motors, so there is no shopping list. Joints, in the order of `controller.py`: {', '.join(robot.names)}.\n"
    n, p, imu, ours, mid = robot.nu, res.get("power"), bool(np.any(gait["fb"])), isinstance(robot.source, dict), np.degrees(middles(robot))
    count, spare, fed = {}, 1 if n <= 8 else 2, res.get("supply")
    got = named_supply(fed["text"]) if fed else None
    full = ours or bool(got)                                # somebody else's body with a named supply gets the whole list too: holder, fuse, charger and wiring hang on the supply, not on the body
    for s in sv.values():
        count[bought(s)] = count.get(bought(s), 0) + 1
    kinds = {s.get("bus", "pwm") for s in sv.values()}
    kind = kinds.pop() if len(kinds) == 1 else "mixed"
    volts = sorted({s["volts"] for s in sv.values() if s.get("volts")})
    v = f"{volts[0]:g} V" if len(volts) == 1 else " and ".join(f"{x:g} V" for x in volts) or "your servo's voltage"
    boards, pins = (n + 15) // 16, pins_for(n) if board == "pins" and kind in ("pwm", "mixed") else {}
    if phone and pins:
        pins = {"ESP32": pins["ESP32"]}
    buy = [(f"{k} servo", f"{c} + {spare} spare" if full else c, "with horns and screws; first only one, for the test below, then the others from one batch") for k, c in count.items()]
    if pins:
        buy += [("Controller: " + either(pins).replace("Pico", "Raspberry Pi Pico"), 1,
                 "the servos plug straight into its pins; no servo board" + ("" if phone or len(pins) == len(PINS) else f". The others have too few pins for {n} servos"))]
    elif kind in ("pwm", "mixed"):
        buy += [("16-channel PCA9685 servo board", boards, "address" + "es" * (boards > 1) + " 0x40" + "".join(f", 0x{0x40 + b:02x}" for b in range(1, boards)) + (": close the address jumpers on the extra ones" if boards > 1 else "")),
                ("Controller: ESP32 (DevKit with a WROOM-32)", 1, "it opens the WiFi that the phone joins") if phone else
                ("Controller: Arduino Uno, Nano or ESP32", 1, "the sketch keeps its tables in flash, so an Uno is meant to be enough")]
    if kind == "feetech":
        buy += [("Feetech bus servo adapter board", 1, "serial in, three-wire servo bus out"),
                ("Controller with a second serial port: ESP32, Mega or Teensy", 1, "an Uno has only one, and it needs that for USB")]
    if kind == "dynamixel":
        buy += [("Controller: OpenRB-150", 1, "not an Uno or Mega with a DYNAMIXEL Shield: this sketch needs a second serial port")]
    if kind not in ("pwm", "mixed", "feetech", "dynamixel"):
        buy += [("Hiwonder bus servo controller board" if kind == "hiwonder" else "The servo maker's board or adapter for this bus", 1,
                 "itwalks has no sketch for this bus: the gait is in `controller.py`, the rest you write yourself")]
    if imu:
        buy += [("MPU6050 motion sensor", 1, "the sketch does not start without it, and lets the servos go after a fall; mount it flat in the trunk: x forward, y left, z up")]
    if not full:
        pass                                                # battery, regulator and fuse are in their own design
    elif got:
        buy += to_feed(got, p, (boards if kind == "pwm" and not pins else 1, "1000 uF, 16 V or more, across the servo supply" + (" at each servo board" if boards > 1 and kind == "pwm" and not pins else "")))
    elif p:
        est = " (from an estimated stall current)" if p["estimated"] else ""
        fuse = fuse_for(p["battery_peak"])
        fit = next((x for x in p["packs"] if x["minutes"] >= 10), None)
        size = (f"{fit['mah']} mAh gives about {fit['minutes']} min and weighs about {fit['grams']} g; it must deliver {fit['c']:g}C" if fit else
                f"about {p['ten_minutes']['mah']} mAh for ten minutes, about {p['ten_minutes']['grams']} g")
        buy += [("Step-down regulator for the servos", 1, f"{p['volts']:g} V out, at least {p['regulator']:g} A continuous{est}, input up to {4.2 * p['cells']:.1f} V"),
                (f"{p['cells']}S lithium battery ({3.7 * p['cells']:.1f} V)", 1, f"{size}. An estimate"),
                ("Fuse and switch", "1 each", f"about {fuse:g} A, in the battery's plus wire, close to the battery"),
                ("Capacitor", boards if kind == "pwm" and not pins else 1, f"1000 uF, {16 if p['volts'] <= 8 else 25} V or more, across the servo supply" + (" at each servo board" if boards > 1 and kind == "pwm" and not pins else "")),
                ("Low-voltage alarm and a lithium charger", "1 each", "an empty pack is a ruined pack"),
                (f"Resistors {10 * divider(4.2 * p['cells']) - 10} kOhm and 10 kOhm", "optional", "so that the sketch notices a low battery, see Wiring")]
    else:
        buy += [("Supply for the servos", len(volts) or 1, f"{v}; no current estimate for this mix of servos: add up the stall currents on their data sheets")]
    if full:
        buy += [("5 V supply for the controller", 1, "a small regulator of its own (1 A), so that a servo jerk cannot reset it" if not got or got["cells"] and got["empty"] > 6 else
                 "a small step-up/step-down converter of its own (1 A), so that a servo jerk cannot reset it: these cells fall too low for an ordinary regulator" if got["cells"] else
                 "of its own, a USB plug or a power bank for example, so that a servo jerk cannot reset it"),
                *[("Bluetooth serial module (HC-05)", "optional", "to steer from a phone")] * (not phone)]
    if button:
        buy += [("Push button", 1, f"between pin {button} of the controller and ground, no resistor")]
    ino = "" if no_sketch or kind not in ("pwm", "mixed", "feetech", "dynamixel") else ino_of(robot)
    feed = "Your servo supply" if not full else "Regulator output" if not got or not got["straight"] else "Plus (behind fuse and switch) and minus of the " + ("battery" if got["cells"] else "supply")
    if kind not in ("pwm", "mixed"):
        where = [(j, "bus", f"id {i + 1}") for i, j in enumerate(robot.names)]
        order = ("Give the servos their ids one at a time, before they go into the robot: new ones all have the same id.",
                 "Chain the servos on the three-wire bus, one short chain per leg if your board has enough sockets."
                 if kind == "feetech" else "Chain the servos on the bus, in any order; the id decides, not the place.",
                 "Feed the servo voltage into the " + ("adapter board" if kind == "feetech" else "board's servo supply terminal") + ". Check on its data sheet that it accepts this voltage and current."
                 + (" A long chain drops voltage: feed it at both ends if the last servos are weak." if n > 8 else ""))
        if kind == "feetech":
            order += ("Adapter RX and TX go to the controller's second serial port (Serial1).",)
    elif pins:
        where = [(j, *(f"GP{x[i]}" if k == "Pico" else f"pin {x[i]}" for k, x in pins.items())) for i, j in enumerate(robot.names)]
        order = ("Servo plugs: the brown or black wire is ground, the red one plus, the third the signal. The signal goes to the pin in the table, and nothing else from the servo goes to the controller.",
                 f"{feed} to the red and black wires of all servos, over a rail or a terminal strip with thick wire. Servo current must not run through the controller, its 5 V pin or a breadboard.",
                 "A wire from the ground of the servo supply to a ground pin of the controller: without it the signals mean nothing.")
    else:
        where = [(j, f"0x{0x40 + i // 16:02x}", f"channel {i % 16}") if not sv[j].get("bus") else (j, "serial bus", f"not driven by this sketch (place {i + 1})")
                 for i, j in enumerate(robot.names)]
        order = ("Controller to the servo board" + "s" * (boards > 1) + ": SDA to SDA, SCL to SCL, " + ("3.3 V to VCC, ground to ground. On the usual ESP32 board SDA is pin 21 and SCL pin 22." if phone else "5 V to VCC (3.3 V on an ESP32), ground to ground."),
                 (f"{feed} to the V+ terminal of each servo board, each with its own pair of wires" if boards > 1 else f"{feed} to the servo board's V+ terminal") + ". V+ and VCC are different: never join them.",
                 "Servo plugs: the brown or black wire is ground. Servo current must not run through the Arduino or a breadboard."
                 + (" This is too much current for the thin copper of a servo board: take plus and minus to the servos from a rail of thick wire, and only the signal from the board."
                    if p and p["regulator"] / boards > 10 else ""))
    lines = [f"# Parts for {robot.name}", "", f"From the simulation: {n} servos, {robot.mass:.2f} kg. Everything about current, minutes and battery weight is an estimate, and no robot has been built from",
             "this list yet. Buy one servo first and test it as described below, before you buy the others.", ""]
    if robot.tested:
        lines += [robot.tested, ""]
    if no_sketch:
        lines += [f"**There is no program for the board: {no_sketch}.**", ""]
    gives = fed and fed["says"].removesuffix(f" ({fed['read']})")
    verdict = res.get("verdict", "WALKS")
    if verdict != "WALKS":
        lines += ["**This robot does not walk yet, not even in simulation. Do not buy anything for it.**" if verdict == "DOES NOT WALK" else
                  "**The simulation found problems, see `report.md`. Fix them before you buy anything.**", ""]
    if kind == "mixed":
        lines += ["**This robot mixes PWM and serial-bus servos. The sketch can only drive the PWM ones; use one kind.**", ""]
    lines += ["## Shopping list" if full else "## What the walk and its program need", "", "| Part | How many | Notes |", "|---|---|---|", *(f"| {a} | {b} | {c} |" for a, b, c in buy), "",
              "Also wire that carries the current, plugs, screws, and the printed or cut parts of the body." + " Leave out what your own design already has." * (not ours) if full else
              "Everything else is in your own design. " + (f"Its supply has to give the servos {p['volts']:g} V and at least {p['regulator']:g} A." if p else f"Its supply has to give the servos {v}."), ""]
    if fed:
        lines += [f"The simulation counted with the supply that you named, {fed['read']}: {gives}." + " **Do not connect it.**" * bool(fed.get("fails")), ""]
    kg = res.get("weights")
    if not ours:
        lines += [f"The simulation counted {robot.mass * 1000:.0f} g for the whole robot, as in your file. If the finished one weighs more, put the real figure into the file and run `walk` again."
                  + (f" In the simulation it still walked with {res['spare_kg'] * 1000:.0f} g more on the trunk." if res.get("spare_kg") else ""), ""]
    elif kg and p:
        lines += [f"The simulation counted {kg['trunk'] * 1000:.0f} g for the trunk without servos. Frame, battery, boards and wires must fit into that; "
                  "if they weigh more, put the real figure into `mass` and run `walk` again."
                  + (f" In the simulation it still walked with {res['spare_kg'] * 1000:.0f} g more on the trunk." if res.get("spare_kg") else ""), ""]
    lines += servo_test_steps(robot, res, ino)
    heads, turned, told = ["Joint", "Servo", *(pins or ("Board" if kind in ("pwm", "mixed") else "Bus", "Place"))], bool(mid.any()), horns(robot)
    if turned:
        heads += ["Middle", "In the file"]
    lines += ["## Which servo goes where", ""]
    if ours:
        lines += ["The end of the name: L is left, R is right. The number counts the joints of a limb from the trunk outwards.", ""]
    if turned:
        lines += ["Middle: the angle of the joint, in the numbers of `robot.xml`, at which its servo stands in the middle of its way. In this pose the horns go on" + ("; the view Build in `robot.html` shows it" if verdict != "DOES NOT WALK" else "") + ". "
                  "In the file: the angle in " + ("the standing pose of your file" if robot.posed else "the pose as drawn") + "." + (f" **{told}**" if told else ""), ""]
    lines += ["| " + " | ".join(heads) + " |", "|---" * len(heads) + "|",
              *(f"| {j} | {sv[j]['name']} | {' | '.join(places)} |" + f" {mid[i]:.0f} degrees | {math.degrees(robot.filed[i]):.0f} degrees |" * turned for i, (j, *places) in enumerate(where)), "", "## Wiring", ""]
    source = "Battery" if not got or got["cells"] else "Supply"
    steps = [f"{source} plus to the fuse, then the switch" + (f", then the regulator input. {source} minus straight to the regulator." if not got or not got["straight"] else ".")] * full + [*order]
    if imu:
        steps.append(("Motion sensor: SDA and SCL to A4 and A5 (Uno, Nano), 20 and 21 (Mega), 21 and 22 (ESP32) or GP4 and GP5 (Pico)" if pins else "Motion sensor: SDA and SCL next to the others")
                     + ", 3.3 V or 5 V as printed on the module, ground to ground.")
    if full and kind in ("pwm", "mixed", "feetech"):
        steps.append("The controller's own 5 V supply: a USB plug or a power bank goes into its USB socket." if got and not got["cells"] else
                     "The controller's own 5 V supply: its input to battery plus (after the switch) and minus, its output to the 5V pin of the controller (VIN on many ESP32 boards, VSYS on a Pico) and to ground. "
                     "Check with a meter that it gives 5 V, and take its plus wire off the controller while a USB cable is plugged in.")
    if full and (got["cells"] if got else p):
        steps.append(f"If you want the low-battery stop: battery plus (after the switch) to the {10 * divider(got['full'] if got else 4.2 * p['cells']) - 10} kOhm resistor, its other end to pin {'34' if phone else 'A0'} and to the 10 kOhm resistor, "
                     f"that one to ground. Then set `BATTERY_PIN = {'34' if phone else 'A0'}` in the sketch. Never connect the battery to a pin without them.")
    between = "" if pins else "adapter board" if kind == "feetech" else "controller board" if kind == "dynamixel" else "servo board" + "s" * (boards > 1)
    grounds = [x for x in ("servo supply" if not full else source.lower() + ", regulator" * (not got or not got["straight"]), between, "controller" * (kind != "dynamixel"), "sensor" * imu) if x]
    steps += ["Capacitor across the servo supply, stripe to minus."] * full + [f"All grounds together: {', '.join(grounds)}."]
    steps += ["Bluetooth module, if used: its TX to the controller's RX, its RX through a divider to TX. Unplug it while you upload."] * (full and not phone)
    lines += [f"{i + 1}. {t}" for i, t in enumerate(steps)]
    most = min(volts_limit(s)["volts"] for s in sv.values()) if volts else None
    lines += ["", "## Check before the first step", "", f"- Set the regulator to {v} with a meter before any servo is connected." if ours and not got else
              f"- Set the regulator to {got['between']['volts'] or (p or {}).get('volts') or volts[0]:g} V with a meter before any servo is connected." if got and not got["straight"] and volts else
              f"- **Do not connect this supply as it is.** These servos take {most:g} V at most, and it gives up to {got['full']:.1f} V: put a regulator between, set to {volts[0]:g} V." if got and most and got["full"] > MUCH * most else
              f"- Measure the supply with a meter before any servo is connected: these servos take {most:g} V at most, and it gives up to {got['full']:.1f} V when {'fresh' if got['cells'] else 'nothing is connected'}."
              + " That is above their data sheet: take a regulator, or cells that give less." * (got["full"] > 1.03 * most) if got and most else f"- Measure the servo supply with a meter before any servo is connected: it was counted with {v}.",
              "- Move every joint by hand through its whole range: nothing may rub, no cable may pull tight.",
              "- Robot in the air. " + (f"Upload `{ino}` with the Arduino IDE. " if ino else "") + "Serial Monitor at 9600 baud. The new sketch moves nothing by itself. Send `c`: all joints go to their middle, one leg after another.",
              ("- Screw the horns on so that every joint stands in its middle: the column Middle above" if turned else "- Screw the horns on so that the robot looks like the drawing") + ". Then go through the servos with `n`: `+` and `-` put each one straight, `t` moves it and says which way it should go, `f` reverses it.",
              "- `S` saves this for good, also when you upload a new gait for the same robot. `x` leaves the setup, and the robot stands."
              + "".join(f" That looks different from the drawing, on purpose. {x}" for x in stance(robot)) + " Its standing pose is another one than the middle." * turned,
              "- First walk in the air, one hand on the switch: send `w`. It stops by itself 5 s after the last letter. Then on the floor, on something that is not slippery.",
              *(["- Tip it over by hand while it stands in the air: the servos must let go. If they do not, the motion sensor is mounted the wrong way round."] if imu else []),
              "- After a minute feel the servos. Too hot to touch means stop."]
    return "\n".join(lines) + "\n"


ON_PAGE = {"dog": "dog12", "hexapod": "hexapod18"}       # built-in bodies that have another name in the links of the page


def load_robot(ref, terrain="flat", servo_name=None, test=None):
    p, legs = Path(ref), None
    if not p.is_file():                 # a folder called `dog` must not hide the built-in dog
        ref = next((ours for ours, theirs in ON_PAGE.items() if theirs == str(ref).lower()), ref)
        legs = re.fullmatch(r"(.+)-(\d+)legs", str(ref))
        built = HERE.parent / "robots" / f"{legs[1] if legs else ref}.json"
        if not built.exists():
            names = sorted(q.stem for q in (HERE.parent / "robots").glob("*.json"))
            raise Problem(f"no file {ref!r}. Built-in robots: {', '.join(names)}; with another number of legs: spider-4legs")
        p = built
    if p.suffix == ".json":
        try:
            src = json.loads(p.read_text(encoding="utf-8-sig"))
        except ValueError as e:
            raise Problem(f"{p}: not valid JSON: {e}")
        if legs:
            src = {**with_legs(src, int(legs[2]) / 2), "name": str(ref)}
        if test:
            src.update({"servo_test": test}, **({"servo": servo_name} if servo_name else {}))
        try:
            return Robot(src, terrain, servo_name)
        except (ValueError, KeyError, TypeError) as e:
            raise Problem(f"{p}: {e}")
    if p.suffix in (".xml", ".urdf", ".mjcf"):
        try:
            if test and not servo_name:
                raise Problem("--servo-test also needs --servo: which servo did you test?")
            return Robot(str(p), terrain, {"name": servo_name, "test": test} if test else servo_name)
        except ValueError as e:
            raise cannot_read(p, e)
    raise Problem(f"{p}: need a robot .json, a MuJoCo .xml or a .urdf")


def cannot_read(path, e):
    """What MuJoCo says about a file it cannot read, and what to do about it."""
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        text = ""
    ros = sorted(set(re.findall(r"package://([^/\"']+)/", text)))
    if ros and re.search(r"open|find|exist|resource|package", str(e), re.I):
        parts_ = sorted({x.rsplit("/", 1)[-1] for x in re.findall(r"package://([^\"']+)", text)})
        return Problem(f"{path}: its shapes are named with package://{ros[0]}/, and only ROS knows where that is. Copy the shape files ({', '.join(parts_[:3])}{', ...' if len(parts_) > 3 else ''}) into the folder of this file, "
                       f"and take the paths out:  sed -E 's#package://[^\"]*/##' {Path(path).name} > flat{Path(path).suffix}   Then use flat{Path(path).suffix}. MuJoCo reads .stl and .obj; convert .dae first. ({str(e).splitlines()[0]})")
    if "mass and inertia of moving bodies" in str(e):
        return Problem(f"{path}: a moving part has no weight, or its inertia is zero. Write both into the file: the weight in kg, with the servos, screws and cells that sit on the part. ({str(e).splitlines()[-1]})")
    return Problem(f"{path}: MuJoCo cannot read it: {e}")


def servo_asked(a):
    """The servos of the command line: --servo for every joint, or --servos FILE.json with one for each."""
    if getattr(a, "servos", None):
        if a.servo or getattr(a, "servo_test", None):
            raise Problem("--servos FILE.json names the servo of every joint; leave out --servo and --servo-test (\"*\" in the file stands for all other joints)")
        if Path(a.robot).suffix not in (".xml", ".urdf", ".mjcf"):
            raise Problem("--servos is for a .xml or .urdf. In a robot.json every link can have its own `servo`")
        return each_servo(a.servos)
    return servo_from_text(a.servo) if a.servo else None


def call_it(robot, path):
    """A robot.xml is called as it calls itself (model="..."), else like its folder: that says more than "robot"."""
    if robot.name == "robot" and Path(path).is_file():
        own = re.sub(r"[^\w-]+", "-", robot.spec.modelname or "").strip("-")[:40]
        robot.name = own if own.lower() not in ("", "mujoco-model", "robot", "model", "scene") else re.sub(r"[^\w-]+", "-", Path(path).resolve().parent.name).strip("-") or robot.name


def stance(robot):
    """How it stands, if not as drawn: whoever builds it compares the two."""
    out = []
    if robot.bent:
        out.append("The legs were drawn straight, and a straight leg cannot step, so it stands with bent knees.")
    if robot.eased:
        out.append(f"It stands with its feet {robot.eased:.0%} closer to the hips than drawn: with the legs that wide, the servos would get too warm just standing. The parts stay as drawn, only the angles differ.")
    return out


def servo_list(robot):
    c = {}
    for n in robot.names:
        s = robot.servos[n]
        x = given(s)
        name = s["name"] + (f" ({x[0] / KG_CM:.2g} kg cm as given, our table {x[1] / KG_CM:.2g})" if x else "")
        c[name] = c.get(name, 0) + 1
    return ", ".join(f"{v}x {k}" for k, v in c.items())


def own_strength(robot):
    """Whoever types the number of a shop gets the verdict of that number. Said once for every such servo, because our table may say no."""
    kinds, out = {bought(s): given(s) for s in robot.servos.values() if given(s)}, []
    for name, (theirs, ours, known) in kinds.items():
        s = SERVOS[known]
        out.append(f"Counted with {theirs / KG_CM:.2g} kg cm for the {name}, as it was typed in. Our table has {ours / KG_CM:.2g}" + f" for the {known}" * (known != name) + f" at {s['volts']:g} V" * bool(s.get("volts")) + f" ({BASIS[s['basis']]})"
                   + (". With that the result may be another one." + f" Try it: --servo {shlex.quote(known)}." if theirs > ours else ", which is more."))
    return out


def amps_text(r):
    a, b = (f"{x:.1f}" for x in r)
    return f"about {a} A" if a == b else f"{a} to {b} A"


def power_table(res, robot=None):
    """The feeding and the weight of the robot, for report.md. robot: with it, how long the supply lasts that was named."""
    p, kg, out = res.get("power"), res.get("weights"), ""
    if p:
        est = " (estimate: no believable stall current is listed for this servo)" if p["estimated"] else ""
        fed = res.get("supply")
        gives = fed and fed["says"].removesuffix(f" ({fed['read']})")
        if fed:
            got, kinds = named_supply(fed["text"]), {s["name"]: s for s in robot.servos.values()} if robot else {}
            t = under_load(got["sup"], *kinds.values(), robot.nu, p["walking"])["range"]["minutes"] if len(kinds) == 1 else None
            out += f"""## Power

You named the supply: {fed['read']}. The exam counted with it.

| | |
|---|---|
| It gives the servos | {gives} |
| Current while walking | {amps_text(p['walking_range'])} on average, {amps_text(p['peak_range'])} at the hardest moment{est}, counted at {p['volts']:g} V |
| All servos blocked at once | {p['all_stalled']:g} A |
""" + ("" if got["straight"] else f"| The regulator has to give | at least {p['regulator']:g} A continuous |\n") + (f"| Walks for | about {t[0]:g} to {t[1]:g} minutes, with a poor and with a good one of this supply |\n" if t else "") + """
These are estimates: current is taken as proportional to torque, with stall current from the data sheet. Standing up, a blocked leg or a fall draw more than walking: measure before you trust it.

"""
        else:
            out += f"""## Power

| | |
|---|---|
| Servo voltage | {p['volts']:g} V |
| Current while walking | {amps_text(p['walking_range'])} on average, {amps_text(p['peak_range'])} at the hardest moment{est} |
| All servos blocked at once | {p['all_stalled']:g} A |
| Regulator | {p['volts']:g} V, at least {p['regulator']:g} A continuous |
| Battery | {p['cells']} lithium cells in series ({p['cells']}S), {p['watts']:.0f} W on average, up to {p['battery_peak']:.0f} A |

| Pack | Weight | Walks for | Must deliver |
|---|---|---|---|
""" + "".join(f"| {p['cells']}S {x['mah']} mAh | about {x['grams']} g | about {x['minutes']} min | {x['c']:g}C |\n" for x in p["packs"]) + f"""
{'' if p['packs'] else 'No common pack up to 8000 mAh can give that peak. '}These are estimates. Current is taken as proportional to torque, with stall current from the data sheet; the range comes from what
servos of this type draw just to turn, and the regulator is sized for its upper end; 85% regulator efficiency, 1.5 W for the controller, 130 Wh per kg of battery and 80% of its charge used. Packs that would have to give more than {C_RATE:g}C are left out.
Standing up, a blocked leg or a fall draw more than walking: measure before you trust it.

"""
    if kg:
        more = res.get("spare_kg")
        out += f"""## Weight

| | |
|---|---|
| Servos | {kg['servos']:.2f} kg |
| Legs, without servos | {kg['limbs']:.2f} kg |
| Trunk, without servos | {kg['trunk']:.2f} kg: this has to cover the frame, the battery and the electronics |
"""
        if more is not None:
            out += (f"| Can carry on top | {'more than ' if res['spare_kg_more'] else 'about '}{more:.2f} kg on the trunk, with this gait |\n" if more else
                    f"| Can carry on top | nothing to speak of: with {res['mass'] * .1:.2f} kg more this gait fails or a servo overheats |\n")
        out += "\n"
    return out


def write_sketch(robot, gait, out, board, phone=False, button=""):
    """The program into its own folder, as the Arduino IDE wants it. Returns its path, or None and why there is none."""
    ino = Path(out, ino_of(robot))
    if phone:                                       # the phone still knows the password of an earlier run
        old = ino.is_file() and re.search(r'WIFI_PASSWORD\[\] = "([^"\\]{8,63})"', ino.read_text(encoding="utf-8"))
        phone = old[1] if old else password()
    try:
        text = sketch(robot, gait, board or "pca9685", phone or "", button or "")
    except Problem as e:
        ino.unlink(missing_ok=True)                 # one from an earlier run would belong to another walk
        return None, str(e)
    ino.parent.mkdir(parents=True, exist_ok=True)
    ino.write_text(text, encoding="utf-8")
    if phone:
        ino.with_name("phone.h").write_text(phone_file(robot, gait), encoding="utf-8")
    else:
        ino.with_name("phone.h").unlink(missing_ok=True)
    return ino, ""


def read_gait(path, robot):
    """A gait.json of this tool for this robot, or a Problem."""
    try:
        gait = json.loads(Path(path).read_text(encoding="utf-8"))
        ok = all(np.shape(gait[k]) == (robot.nu,) for k in WAVES) and np.shape(gait["fb"]) == (robot.nu, len(SIGNALS)) and all(np.isfinite(v).all() for v in as_batch(gait).values()) and gait["freq"] > 0
    except (OSError, ValueError, KeyError, TypeError) as e:
        raise Problem(f"{path}: not a gait.json of this tool: {type(e).__name__}: {e}")
    if not ok:
        raise Problem(f"{path}: this gait is for {np.size(gait['sin'])} joints, the robot has {robot.nu}" if np.size(gait["sin"]) != robot.nu else f"{path}: this gait.json is damaged")
    return dict(gait, mode=gait["mode"] if gait.get("mode") in ("alternate", "together") else "free")


def hopeless(robot, supply, threads=None):
    """What is wrong with body or battery, if it is wrong whatever the search finds. Found in seconds, not after minutes of searching."""
    if supply and robot.amps is not None:                 # with the lower end of what trained walks asked for
        fails = feeding(robot, supply, float((robot.amps * (robot.idle + (1 - robot.idle) * QUICK["walk"][0])).sum()))[0]["fails"]
        if fails:
            return fails
    sim = Sim(with_play(robot, robot.play, fine=False), threads)
    st = stand(robot, sim, robot.home[robot.qadr], np.random.default_rng(96))
    sim.close()
    return cannot_stand(robot, st)


def not_over(out, robot):
    """`walk` writes robot.xml, controller.py and more into its folder. It must not write over the drawing it reads, nor into a folder where somebody keeps files of these names."""
    mine = [n for n in ("robot.xml", "controller.py", "gait.json", "parts.md", "report.md") if (out / n).is_file()]
    if Path(robot).is_file() and any((out / n).samefile(robot) for n in mine) or mine and not (out / "states.npz").is_file():        # states.npz: a folder that `walk` made
        raise Problem(f"-o {out}: there {'are' if len(mine) > 1 else 'is'} {', '.join(mine)} in it, and walk would write over {'them' if len(mine) > 1 else 'it'}. Name a new folder, like -o {out / 'walk'}")


def cmd_walk(a):
    asked = servo_asked(a)
    r = load_robot(a.robot, a.terrain, asked, a.servo_test)
    weighed(r)
    if r.tested:
        print(r.tested)
    call_it(r, a.robot)
    out = Path(a.out or f"{r.name}-walk")
    not_over(out, a.robot)
    if a.power:                                      # it practises with the volts that are left; the exam then counts with the amps of the walk that was found
        r.supply = a.power                           # until then as in `quick_power`: servos in the middle of what trained walks asked of them
        first, fed = feeding(r, a.power, 0.0 if r.amps is None else float((r.amps * (r.idle + (1 - r.idle) * sum(QUICK["walk"]) / 2)).sum()))
        r.fed = np.maximum(fed, OFF)                 # nothing can be learned where the servos are off; the exam counts those worlds
        print(f"Battery, before the first step: {first['says']}")
    board = board_for(r, a.board)                    # before it learns: it may be impossible
    remote_fits(r, board, a.phone, a.button, a.imu or (len(r.feet) < 4 and not a.no_imu))
    start = read_gait(a.start, r) if a.start else None
    no = hopeless(r, a.power, a.threads)
    if no:
        print(f"DOES NOT WALK: {' '.join(no)}\nSo it did not search for a gait, and nothing was written: none could help. Change this first, then run it again")
        return 1
    out.mkdir(parents=True, exist_ok=True)
    imu = a.imu or (len(r.feet) < 4 and not a.no_imu)
    print(f"{r.name}: {r.nu} servos, {r.mass:.2f} kg, {len(r.feet)} feet, terrain {a.terrain}, "
          f"{'with' if imu else 'without'} a motion sensor. Learning...", flush=True)
    told = own_strength(r) + r.notes + stance(r) + [horns(r)] * bool(horns(r))
    for x in told:
        print(" -", x)
    r.max_load = a.max_load
    gait, res, states = practise(r, a.walks, imu, a.seed, a.threads, start, a.once, lambda s: print(s, flush=True))
    fall = res.pop("_fall", None)
    finish(r, gait, res, a.threads, not a.no_steer, lambda s: print(s, flush=True))
    res.update(robot=r.name, terrain=a.terrain, servos=servo_list(r), imu=imu)
    (out / "gait.json").write_text(json.dumps(gait), encoding="utf-8")
    np.savez_compressed(out / "states.npz", states=states[::4].astype("f4"), source=json.dumps(r.source if isinstance(r.source, dict) else "robot.xml"), name=r.name,        # the copy beside it: no path of this computer
                        terrain=a.terrain, servo=json.dumps(asked) if isinstance(asked, dict) else asked or "")
    hot = max(res["load"].items(), key=lambda kv: kv[1])
    own = any(v["name"] == "from model" for v in r.servos.values())       # its motors speak a language of their own
    mute = own or any(v.get("bus", "pwm") not in DRIVERS for v in r.servos.values())       # no sketch for these
    ino, no_ino = write_sketch(r, gait, out, board, a.phone, a.button) if not mute else (None, "" if own else "itwalks cannot speak the bus of these servos")
    mute = ino is None
    left = leave_page(out, r, states, res, fall, live(r, gait), not a.no_video, ino_of(r) if ino else "")
    video = left["video"] and left["video"].name
    (out / "controller.py").write_text(controller(r, gait), encoding="utf-8")
    (out / "parts.md").write_text(parts(r, gait, res, board or "pca9685", no_ino, a.phone, a.button), encoding="utf-8")
    export_xml(r, out / "robot.xml")
    (out / "result.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    lead = {"WALKS": "It walks in simulation, stays up when the world changes, and no servo is overloaded.",
            "WALKS, WITH PROBLEMS": "It walks in simulation, but fix what is listed below before you build it.",
            "DOES NOT WALK": "Do not build this one yet."}[res["verdict"]]
    probs = "## What to fix\n\n" + "\n".join(f"- {p}" for p in res["problems"]) + "\n" if res["problems"] else ""
    notes = "\n## Good to know\n\n" + "\n".join(f"- {x}" for x in told) + "\n" if told else ""
    n, blind = res["disturbed"]["worlds"], res.get("walked_without_sensor", 0)
    sens = "none needed" if not imu else (f"MPU6050 or similar. With its signal cut this gait kept walking in {blind} of {n} worlds"
                                          + (": a gait without a sensor is worth a try, `--no-imu`" if blind >= EXAM["clean"] * n else ""))
    (out / "report.md").write_text(REPORT.format(
        **{k: v for k, v in res.items() if k not in ("problems", "disturbed", "play")}, name=r.name, lead=lead, problems=probs, notes=notes, loose=r.play, typical=res["disturbed"]["median_distance"],
        push="not even 0.1 m/s in the ideal world" if not res["shove"] else f"{res['shove']:.1f} m/s{' or more' * (res['shove'] >= SHOVES[-1])} in the ideal world, in at least 29 of 32 tries from eight sides",
        play="; ".join(f"{v:.2f} m/s with {k} degrees of play in every servo" if v else f"falls with {k} degrees" for k, v in res["play"].items()),
        exam="".join(f"| {a} | {b} |\n" for a, b in exam_rows(res)[1:]), fine=res["fine_physics"]["distance"],
        finefell=", but it falls" if res["fine_physics"]["fell"] else "", sensor=sens, video=f"- `{video}`: the walk as a video\n" if video else "",
        buy="the joints in their order; no shopping list, because the robot has its own motors" if own else "what to buy, which servo goes on which channel, how to wire it",
        ino=(f"- No program for the board: {no_ino}\n" if no_ino else "") if mute else f"- `{ino.relative_to(out).as_posix()}`: the gait for real servos, with remote control over the serial port{' and a page for the phone (an ESP32 opens its own WiFi; not yet tried on a real one)' * a.phone}\n",
        steers="not tried (--no-steer)" if a.no_steer else steer_text(res) if "steering" in res or res["verdict"] != "DOES NOT WALK" else "not tried",
        weak=how_weak(res), inertia=INERTIA, feeding=power_table(res, r)), encoding="utf-8")
    print(f"\n{res['verdict']}: {res['speed']:.2f} m/s, {res['disturbed']['walked']}/{res['disturbed']['worlds']} changed worlds, "
          f"hottest servo {hot[0]} at {hot[1]:.0%} of stall torque")
    print("Battery: " + (res["supply"]["says"] if res["supply"] else "counted with full volts: name the battery with --power"))
    for x in own_strength(r):
        print("Servo: " + x)
    if res["verdict"] != "DOES NOT WALK":
        if not a.no_steer:
            print("Steers: " + steer_text(res))
        p = res["power"]
        if p:
            print(f"Power: {amps_text(p['walking_range'])} walking, {amps_text(p['peak_range'])} at most, at {p['volts']:g} V{' (estimate)' if p['estimated'] else ''}"
                  + ("" if res["supply"] else f"; a battery for ten minutes weighs about {p['ten_minutes']['grams']} g"))
    for p in res["problems"]:
        print(" -", p)
    if ino:
        print(f"Board program: {ino}\n  " + {"pins": f"its {r.nu} servos plug straight into the pins of an {'ESP32' if a.phone else either(pins_for(r.nu))}. With a PCA9685 servo board instead: --board pca9685",
                                             "pca9685": f"its {r.nu} servos plug into " + ("a PCA9685 servo board." if r.nu <= 16 else f"{(r.nu + 15) // 16} PCA9685 servo boards, 16 on each.") + (" Straight into the pins of the controller instead: --board pins" if pins_for(r.nu) else ""),
                                             None: "its servos sit on a bus"}[board])
        if a.button:
            pin, no = button_pin(r, board, a.button, a.phone, imu)
            print(f"  Button: between pin {pin} and ground. It works once a setup is saved" + "".join(f". Not on {k}: {why}" for k, why in no.items()))
        if a.phone:
            net = dict(re.findall(r'const char (WIFI_\w+)\[\] = "(.*?)"', ino.read_text(encoding="utf-8")))
            print(f"  Phone: an ESP32 with this program opens the WiFi \"{net['WIFI_NAME']}\", password {net['WIFI_PASSWORD']}, page http://192.168.4.1. phone.h beside it belongs to it. Not yet tried on a real ESP32, only against stand-ins")
    elif no_ino:
        print(f"No board program: {no_ino}")
    print(f"Open this for the person: {left['page']}" + (f"\nTo send to a friend: {left['video']}" if video else ""))
    print(f"See {out}/report.md, {out}/parts.md")
    return 0 if res["verdict"] != "DOES NOT WALK" else 1


def cmd_check(a):
    if a.power:
        supply_asked(a.power)                        # before anything is drawn
    r = load_robot(a.robot, a.terrain, servo_asked(a), a.servo_test)
    call_it(r, a.robot)
    if r.tested:
        print(r.tested)
    png = Path(a.out or f"{r.name}-check.png")
    if png.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp") or png.is_dir():         # a folder, as for `walk` and `exam`
        png = png / f"{r.name}-check.png"
    png.parent.mkdir(parents=True, exist_ok=True)
    blind = None
    try:
        snapshot(r, png)
    except NoGraphics as e:                              # the numbers below still count
        blind = str(e)
    sim = Sim(r, a.threads)
    z = np.zeros((1, r.nu))
    M = sim.run(dict(off=z, sin=z, cos=z, sin2=z, cos2=z, fb=np.zeros((1, r.nu, 6)), freq=np.ones(1)), 2.0)
    sim.close()
    load = M["torque_rms"][0] / r.full
    print(f"{r.name}: {r.nu} joints ({servo_list(r)}), {r.mass:.2f} kg, body {r.height * 100:.0f} cm above ground, "
          f"{len(r.feet)} feet, left-right symmetric: {'yes' if r.symmetric else 'no'}")
    kg = weights(r)
    if kg:
        print(f"weights: servos {kg['servos']:.2f} kg, legs {kg['limbs']:.2f} kg, trunk {kg['trunk']:.2f} kg (the trunk's figure has to cover frame, battery and electronics)")
    notes = own_strength(r) + r.notes + r.doubts
    try:
        weighed(r)
    except Problem as e:
        notes.append(str(e))
    into = drawn_into(r, [r.home])
    if into:
        notes.append(drawn_into_says(into) + ".")
    own = isinstance(r.source, dict)                         # somebody else's file may put 0 anywhere: there the middle of the servo is the middle of the range
    far = [n for n, x, h in zip(r.names, r.range, r.home[r.qadr]) if not r.servos[n].get("bus") and r.servos[n]["name"] != "from model" and (np.abs([*x, h]).max() if own else np.ptp(x) / 2) > math.radians(91)]
    if far:
        notes.append(f"{far[0]} may turn more than 90 degrees from its middle. An ordinary PWM servo cannot: the sketch stops it there. " + ("Keep `range` within -90 to 90." if own else "Give it a range of 180 degrees in all, or less."))
    if max(r.size, r.height) > 3:
        notes.append(f"It is {max(r.size, r.height):.1f} m large. Lengths are in meters: was one of them written in millimeters?")
    if abs(r.com0[1] - r.home[r.fq + 1]) > .05 * r.size:
        notes.append(f"Its weight sits {abs(r.com0[1] - r.home[r.fq + 1]) * 1000:.0f} mm off the middle. Is a part of the body missing on the other side?")
    if M["fell"][0]:
        notes.append("It cannot even stand: it tips over or folds in 2 s. Put the feet under and around the body.")
    if not r.symmetric:
        notes.append("Not left-right symmetric, so the search is harder. " + ("Use \"mirror\": true for paired limbs if that was not on purpose." if isinstance(r.source, dict) else "Compare the left with the right side, seen in the direction +x in which it walks: places, weights, ranges."))
    if len(r.feet) < 2:
        notes.append("Fewer than two feet reach the ground as drawn. Check the lowest points of the legs.")
    k = int(load.argmax())
    if load[k] > HOT:
        notes.append(f"Just standing, {r.names[k]} already holds {load[k]:.0%} of its stall torque. Stronger servo, shorter legs or less weight.")
    notes += stance(r)
    if horns(r):
        middle = png.with_name(f"{png.stem.removesuffix('-check')}-horns{png.suffix}")
        if not blind:
            snapshot(r, middle, horn_pose(r))
        notes.append(horns(r) + ("" if blind else f" {middle} shows the pose in which they go on."))
    if a.power:
        notes.append("Battery, before the first step: " + feeding(r, a.power, 0.0 if r.amps is None else float((r.amps * (r.idle + (1 - r.idle) * sum(QUICK["walk"]) / 2)).sum()))[0]["says"] + ". `walk` counts with its own amps.")      # as in `walk`
    if r.overlaps:
        notes.append("Parts that overlap as drawn (fine at a joint): " + ", ".join("+".join(p) for p in r.overlaps[:6]))
    for n in notes:
        print(" -", n)
    print(f"No picture: {blind}. Without one, look at robot.html after `walk`: is it the robot you meant?" if blind else f"Now LOOK at {png}: is it the robot you meant?")
    return 1 if M["fell"][0] else 0


def servo_from_text(text):
    """What somebody typed after --servo -> what can stand in robot.json."""
    own, near = own_numbers(text), another(text)
    if own:
        return own
    if near:
        raise Problem(f"{near[0]} is not in the table. It holds the {near[1]} ({moves(SERVOS[near[1]]) / KG_CM:.1f} kg cm, {SERVOS[near[1]]['speed']:g} rad/s), which may be a different servo. "
                      f'Give the numbers of yours: --servo "{near[0]} 20 kg cm, 11.1 rad/s, 68 g, 12 V, 2.7 A" (strength, speed without load, weight, volts, amps when blocked)')
    hits = find_servo(text)
    best = next((h for h in hits if h["why"] in ("name", "test", "number")), hits[0] if len(hits) == 1 else None)
    if not best:
        raise Problem(f"unknown servo {text!r}. " + (f"Did you mean {', '.join(h['name'] for h in hits)}?" if hits else f"Known: {', '.join(SERVOS)}; or a strength like \"20kg\", your own test like \"600 g at 10 cm\", or the numbers of the data sheet: \"20 kg cm, 11.1 rad/s, 68 g, 12 V\""))
    return best["servo"]


def servo_numbers(s):
    """Where the strength of this servo comes from, for whoever passes the answer on."""
    out = dict(name=s["name"], torque=s["torque"], moves=moves(s), kg_cm=round(moves(s) / KG_CM, 1), volts=s.get("volts"), basis=s.get("basis", "yours"), says=BASIS[s.get("basis", "yours")])
    if s.get("tested"):
        out["says"] = s["tested"]
    f = HERE.parent / "references" / "servos.json"           # not there if somebody took only this file
    row = next((x for x in json.loads(f.read_text(encoding="utf-8"))["servos"] if x["name"] == s["name"]), None) if f.is_file() else None
    if row:
        out.update(copies=row["copies"], notes=row["notes"], sources=[dict(what=x["what"], url=x["url"]) for x in row["sources"]])
    return out


# Rotor inertia that others found by fitting recorded motion, kg m2 at the horn: github.com/Rhoban/bam, read 25 Dec 2026. Only to say how far our rule is off
FITTED = {"STS3215": .0261, "STS3215-12V": .028, "XL-320": .0011, "MX-64": .012}


def servo_model(s):
    """One servo as a simulation should have it: {what: dict(value, unit, says)} in SI units, each with where it comes from, and the lines for a MuJoCo file.
    These are the numbers of `Robot._finish` and `EXAM`; a test compares them."""
    E, info, top = EXAM, servo_numbers(s), moves(s)
    f = HERE.parent / "references" / "servos.json"
    row = next((x for x in json.loads(f.read_text(encoding="utf-8"))["servos"] if x["name"] == s["name"]), {}) if f.is_file() else {}

    def said(key):
        """Who says it, by kind: "measured (habr.com, arxterra.com), listed (towerpro.com.tw)"."""
        by = {}
        for x in row.get("sources", []):
            if key in x["what"]:
                site = urllib.parse.urlparse(x["url"] or "").netloc.removeprefix("www.")
                by.setdefault(x["basis"], []).extend([site] if site and site not in by.get(x["basis"], []) else [])
        return ", ".join(word + (f" ({', '.join(by[k])})" if by[k] else "") for k, word in (("measured", "measured"), ("similar", "from a similar one"), ("listed", "listed"), ("estimate", "an estimate")) if k in by)

    m = {}
    put = lambda key, value, unit, says: m.update({key: dict(value=float(f"{value:.3g}"), unit=unit, says=says)})
    lo, hi = E["strength"]
    listed, mine = row.get("claimed"), s.get("tested")
    from_ = mine.rstrip(".") if mine else said("lift" if top < s["torque"] * .999 else "torque") or info["says"]
    if not mine:
        from_ += f", {s['copies']} cop{'y' if s['copies'] == 1 else 'ies'}" if s.get("copies") else "" if "nobody" in from_ or s.get("basis") == "yours" else ", nobody's test found"
        from_ += f"; stalled {s['torque']:.3g}, but it lifts less" if top < s["torque"] * .999 else f"; the shop says {listed:.3g}" if listed and abs(listed - top) > .02 * top else ""
    put("torque", top, "N m", from_ + f". Copies, heat and battery: try {lo:.0%} to {hi:.0%} of it, cheap copies {E['copies'][0]:.0%} to {E['copies'][1]:.0%}")
    put("speed", s["speed"], "rad/s", (said("speed") or "an estimate, borrowed from a servo of that strength" if s.get("basis") != "yours" or s.get("tested") else "yours or borrowed") + ". Without load; the torque falls evenly to zero there")
    fit = FITTED.get(s["name"])
    put("inertia", .04 * top / s["speed"], "kg m2", "our rule (0.04 s x torque / speed), nobody measured it. " + (f"github.com/Rhoban/bam fitted {fit:.3g} to recorded motion of this servo" if fit else
        "For four bus servos fitted by github.com/Rhoban/bam the fit gave 0.5 to 1.9 times our rule") + ". Try half and double")
    put("friction", .02 * top, "N m", "our rule, 2% of the torque")
    put("stiffness", top / math.radians(8), "N m/rad", f"our rule: full torque when it is 8 degrees off. No data sheet says it; try {E['stiff'][0]} to {E['stiff'][1]} degrees")
    put("play", 2, "degrees", "our rule for every hobby servo. One course text gives 2 to 4 for SG90 and MG90S, without a method (applied-ee.github.io)")
    put("delay", (E["delay"] - 1) * CTRL_DT, "s", "at most; try 0, 0.02 and 0.04. Worked out, not measured: a pulse every 20 ms waits up to 20, the servo itself needs 10 to 20 more")
    put("lasting", (s.get("rated") or E["warm"]) * s["torque"], "N m", ("the maker's limit for long work" if s.get("rated") else f"{E['warm']:.0%} of the torque: our calculation, makers allow 20 to 33%") + ". Root mean square over a walk")
    amps, sure = stall_amps(s)
    if amps:
        put("amps", amps, "A", (said("stall_amps") or "yours" if s.get("amps") else "an estimate") + ". Stalled; less load, fewer amps in proportion")
    put("weight", s["mass"], "kg", said("mass") or "yours or borrowed")
    v = {k: x["value"] for k, x in m.items()}
    lines = dict(joint=f'<joint damping="{top / s["speed"]:.3g}" armature="{v["inertia"]:g}" frictionloss="{v["friction"]:g}"/>', actuator=f'<position kp="{v["stiffness"]:g}" forcerange="-{v["torque"]:g} {v["torque"]:g}"/>')
    return dict(name=s["name"], volts=s.get("volts"), model=m, mujoco=lines)


def tell_model(text, as_json):
    """`servo NAME --model`: what somebody needs who writes a simulation of their own."""
    out = servo_model(servo(servo_from_text(text)))
    if as_json:
        print(json.dumps(out, indent=1))
        return 0
    print(f"{out['name']} for a simulation" + (f", at {out['volts']:g} V" if out["volts"] else ""))
    for k, x in out["model"].items():
        print(f"  {k:<10}{x['value']:g} {x['unit']}".ljust(30) + x["says"])
    print("\nIn a MuJoCo file, angles in radians, for each joint:\n  " + "\n  ".join(out["mujoco"].values()))
    print("Play: a second hinge at the same place with a range of 2 degrees. `exam` tests with all of this, also with weak copies.")
    return 0


def cmd_servo(a):
    """What the table knows about a servo: name, strength and where it comes from. So that nobody has to read all 68, with their sources."""
    hits, near, own = find_servo(a.text), another(a.text), own_numbers(a.text)
    if near and not own and not a.json and not a.model:              # `tell_model` refuses, and says the same
        print(f"{near[0]} is not in the table. This is the {near[1]}, which may be a different servo. If you know the numbers of yours, give them: --servo \"{near[0]} 20 kg cm, 11.1 rad/s, 68 g, 12 V\"")
    if a.model:
        return tell_model(a.text, a.json)
    if own:
        hits = [dict(name=own["name"], why="number", says=f"{own['torque'] / KG_CM:.1f} kg cm, your number", servo=own)] + [h for h in hits if h["name"] in SERVOS]
    if not hits:
        raise Problem(f"no servo like {a.text!r} in the table of {len(SERVOS)}. Try a part of the name, a strength like \"20kg\", or what one lifted, like \"600 g at 10 cm\"")
    found = [dict(name=h["name"], why=h["why"], says=h["says"], servo=h["servo"], **{k: v for k, v in servo_numbers(servo(h["servo"])).items() if k not in ("name", "says")},
                  **{k: s[k] for k in ("speed", "mass", "amps", "volts_max", "class", "lift", "holds", "at") if s.get(k) is not None}, **(dict(asked=near[0], known=False) if near and not own else {})) for h in hits for s in [servo(h["servo"])]]
    if a.json:
        print(json.dumps(found, indent=1))
        return 0
    f = found[0]
    print(f"{f['name']}: {f['says']}" + (f", {f['copies']} cop{'y' if f['copies'] == 1 else 'ies'} tested" if f.get("copies") and f["why"] != "number" else "") + (f", at {f['volts']:g} V" if f["volts"] else ""))
    facts = [f"{f['speed']:.3g} rad/s without load", f"{f['mass'] * 1000:.0f} g", f["class"] + " size" if f.get("class") else "", f"{f['amps']:g} A stalled" if f.get("amps") else "stall current is an estimate",
             f"at most {f['volts_max']:g} V" if f.get("volts_max") else "", f"holds {f['holds'] / KG_CM:.1f} kg cm once it stands, more than it lifts" if f.get("holds") else ""]
    print("  " + ", ".join(x for x in facts if x) + ".")
    if f.get("at"):
        print("  At other volts: " + ", ".join(f"{v:g} V {t / KG_CM:.1f} kg cm" for v, t in f["at"]) + ".")
    if f.get("notes"):
        print("  " + f["notes"])
    if own and own.get("guessed"):
        print(f"  Not given: {own['guessed']}.")
    print(*(f"  {', '.join(x['what'])}: {x['url']}" for x in f.get("sources") or [] if x["url"]), sep="\n")
    if len(found) > 1:
        print("Also: " + "; ".join(f"{x['name']} ({x['kg_cm']:g} kg cm)" for x in found[1:8]) + ("; and more" if len(found) > 8 else ""))
    return 0


def feet_chart(source, here, threads=None):
    """The chart for legs that stand out to the side: the same legs, feet closer in and further out. here: dict(feet, holds, race, bare) of this robot. `feetChart` on the page."""
    rows, kg = [here], lambda x: None if x is None else round(x, 3)
    for side in ((1.3, 1.6), (.8, .65, .5)):
        last = here
        for x in side:                                       # outwards from this robot: the neighbor tells where to look
            feet = here["feet"] * x
            sc = Scales(Robot(planted(feet_at(source, feet))), threads)
            a, b = sc.limit(1.0, [v * last["feet"] / feet * y for v in (last["holds"], last["race"]) if v for y in (.85, 1.0, 1.18)])
            sc.close()
            # never promise that a robot holds more with its feet further out
            pick = (lambda new, old: None if None in (new, old) else min(new, old)) if x > 1 else (lambda new, old: max(new or 0, old or 0) or None)
            last = dict(feet=round(feet, 4), holds=kg(pick(a, last["holds"])), race=kg(pick(b, last["race"])), bare=kg(sc.bare))
            rows.append(last)
    return sorted(rows, key=lambda c: c["feet"])


def lever(robot, joint):
    """How far the foot stands out from the shaft of this joint, seen from above, m: the lever that the weight pulls on. The feet may be pulled in, see `stance`."""
    return max((float(abs(J[2, robot.names.index(joint)])) for J in robot.jac), default=0.0)


def preset(name):
    """What references/presets.json says about a robot that somebody else published, or None."""
    f = HERE.parent / "references" / "presets.json"
    return next((x for x in json.loads(f.read_text(encoding="utf-8"))["presets"] if x["id"] == name), None) if f.is_file() else None


def to_buy(s, power, supply=None):
    """One voltage and one current for the shop. A servo's numbers are for 4.8 V, say, and everybody feeds it 6: say what that changes. The page: `regulator` in ask.js."""
    most, amps = volts_limit(s)["volts"], power["regulator"]
    volts = min(most, s["volts"] if s["volts"] >= 6 else 6 if most > 6 else 5)
    advice = next((m for m in (re.search(r"gives ([\d.]+) V and ([\d.]+) A", x) for x in (supply or {}).get("fix", [])) if m), None)
    if advice:
        volts, amps = float(advice[1]), float(advice[2])
    k = volts / s["volts"]
    more = math.floor(20 * (strength_at(s, volts) - 1) + 1e-9) * 5
    return dict(volts=volts, amps=amps, note=f"At {volts:g} V these servos are about {more}% stronger than at {s['volts']:g} V, and stalled they pull up to {power['stall'] * k:.0f} A." if more > 0 else "")


def ask_link(name, s, total=None, leg=None, power=None, feet=None, count=None):
    """The same question on the page, to send to somebody: .../#ask=dog12,MG996R@70%,2kg,14cm,4+AA. name: a built-in body, s: its servo. feet: instead of a leg length
    how far out they stand, 12cm+out. count: how many servos, if not as many as the body has. As `askHash` in web/ask.js."""
    m = re.fullmatch(r"(.+)(-\d+legs)", name)
    body = (ON_PAGE.get(name) or (ON_PAGE.get(m[1], m[1]) + m[2] if m else name)) + (f"-{count}servos" if count else "")
    known, share = s["name"] in SERVOS, moves(s) / moves(servo(s["name"])) if s["name"] in SERVOS else 1
    parts = [body, (s["name"].replace(" ", "+") if known else f"{rnd(moves(s) / KG_CM, 1):g}kg") + (f"@{share:.0%}" if abs(share - 1) > .004 else ""), f"{rnd(total, 3):g}kg" if total else "",
             f"{rnd(100 * feet, 1):g}cm+out" if feet else f"{rnd(100 * leg, 1):g}cm" if leg else "",
             urllib.parse.quote(" ".join(re.sub(r"\s*,\s*", ", ", power).split()), safe="!~*'()").replace("%20", "+") if power else ""]
    while not parts[-1]:
        parts.pop()
    return "https://abdumutalipabay0.github.io/itwalks/#ask=" + ",".join(parts)


OURS = {"weight": ("The weight", "--weight (kg, everything together)"), "leg length": ("The leg length", "--leg (m, upper plus lower leg)"),
        "feet": ("How far out the feet stand", "--feet (m, along the floor from a foot to the servo that lifts its leg)")}
LEVELS = dict(sinks="it sinks", drops="it stands, but goes down when it walks", doubtful="it stands, but has little left for walking", race="it stands, and walking is worth a try")


def supply_says(s):
    """What the supply does to this robot. Volts and strength come as a range: cells of the same name differ that much."""
    span = lambda x, wide, coarse, fine: " to ".join(dict.fromkeys(f"{round(v / k) * k:.3g}" for k in [coarse if x[1] - x[0] > wide else fine] for v in x))
    left = lambda u: f"{span(u['volts'], 1, .5, .1)} V reach the servos, {span([100 * v for v in u['strength']], 10, 5, 1)}% of the strength we count"
    first, worse, standing = f"Supply: {s['read']}.", s["level"] != s["alone"], s["level"] == "sinks"
    if s["alone"] == "sinks":
        return [first + " It makes no difference: the servos are too weak on any supply."]
    if s["gives_up"]:
        first += f" {s['gives_up']}"
    elif worse:
        first += f" On this {LEVELS[s['level']]}: {'just standing' if standing else 'when it walks'}, {left(s['stand' if standing else 'walk'])}."
    elif s["perhaps"]:                       # enough at the lower end of the amps, not at the upper one
        stops = next((u for u in s["most"].values() if u["shuts_down"]), None)
        first += f" Perhaps enough: walking takes {amps_text(s['asks'])}, and " + (f"it gives about {stops['amps']:.1f} A." if stops else f"at the upper end {left(s['most']['walk'])}.")
    elif not s["dangers"]:
        first += f" When it walks, {left(s['walk'])}."
    if s["bad_example"] == s["good_example"]:
        return [first]
    bad, good = (("a regulator that falls short of its label", "one that really gives its amps") if "regulator" in (s["walk"]["limit"], s["peak"]["limit"]) else
                 ("a poor one", "a good one") if s["kind"] in POWER["supplies"] else ("weak or nearly empty cells", "good and full ones"))
    return [first, f"Supplies with the same name differ, and here that decides. With {bad} {LEVELS[s['bad_example']]}. With {good} {LEVELS[s['good_example']]}."]


def cm(x):
    return f"{100 * x:.1f}".removesuffix(".0") + " cm"


def limits_tell(out, count, volts, bare, legs):
    """The answer of the command in plain sentences. Two limits, never one: what holds standing still is far more than what can walk. No sentence may promise a walk."""
    kg = lambda x: f"{round(100 * x) * 10} g" if x < .995 else f"{x:.1f} kg"
    s, m, number = out.get("supply") or {}, out["max_kg"], re.fullmatch(r"([\d.]+ kg cm) servo", out["servo"])
    alone, size = s.get("alone", out["level"]), f"with its feet {cm(out['feet'])} out" if "feet" in out else f"with {cm(out['leg'])} legs"
    who = (f"{count} servos of {number[1]}" if number else f"{count} {out['servo']}" if out["servo"] in SERVOS else f"{count} of these servos") + (f" at {volts:g} V" if volts and not s else "")
    says = [*s.get("dangers", []), *(supply_says(s) if s.get("verdict") else [])]
    if s and not s["verdict"]:
        says.append(f"Supply: {s['read']}. The volts or amps of this servo are not known, so nobody can say what this supply does to it. That is not an all-clear.")
    if m["holds"] is None and out["load"] < .5:                          # its servos hardly work, and still it does not stand
        return says + [f"{size[0].upper() + size[1:]} this robot does not get off the floor, however light it is: its body sags onto the floor or close to it. Stronger servos hardly help. "
                       + ("Put the feet closer to the body." if "feet" in out else "It needs longer legs or a flatter body.")]
    if m["holds"] is None:
        return says + [f"{who} are too weak for this robot. {size[0].upper() + size[1:]} they cannot even hold up the bare servos and legs, {kg(bare)}. "
                       + ("Feet closer to the body" if "feet" in out else "Shorter legs") + " or stronger servos."]
    if out["posts"]:
        return says + ["Its legs stand like posts, so its servos carry almost nothing while it stands. That says little about how heavy it may be, and nothing about walking. Only `walk` shows that."]
    says.append(("With a supply that keeps its volts " if s.get("level", alone) != alone else "In simulation ") + f"{who} hold this robot up to about {kg(m['holds'])} in all {size}, standing still. "
                f"At {out['mass']:.2f} kg {LEVELS[alone]}." + (" Even at its lightest there is little left for walking." if not m["race"] else "" if alone == "race" else f" For walking keep it well under {kg(m['race'])}: that is the edge, no target."))
    if legs < 3:
        says.append("On two legs balance decides, and standing says nothing about that. Only `walk` shows it.")
    if out["gets_up"] is False and s.get("level", alone) not in ("sinks", "drops"):      # None: on two or three feet it is balance that decides
        says.append("It holds this pose, but it cannot get up by itself: lift it onto its feet, also after every fall.")
    if alone == "doubtful" and out["load"] > EXAM["hot"]:
        says.append(f"Just standing takes {out['load']:.0%} of {'what is left of ' if s else ''}their strength ({out['joint']}). Above half they overheat within minutes.")
    five = out.get("at_5_volts")
    if five and five["level"] != out["level"]:
        says.append(f"On 5 V {LEVELS[five['level']]}" + (f": then they hold about {kg(five['holds'])}." if five["level"] == "sinks" else "."))
    if "feet" in out:
        says.append(f"Its feet stand {cm(out['feet'])} out, along the floor from the servo that lifts the leg. That is what counts, not the length of the leg: twice as far out needs twice the strength.")
    else:
        says.append(f"This counts on its stance: seen from above, the foot is {cm(out['lever'])} away from the hardest-working servo ({out['joint']}). Further out it needs more strength in the same proportion.")
    return says


def by_hand(r, out, s):
    """The sum that everybody can check on paper: what one foot carries in a step, how far from the servo that lifts it, and what that servo has. Weights in kg, `arm` in m, the rest in kg cm.
    None where it says nothing: on two or three feet balance decides, and legs like posts have no lever."""
    n, arm = len(r.feet), out.get("feet") or out["lever"]
    if n < 4 or out["posts"] or arm < .005:
        return None
    foot = out["mass"] * (.5 if n < 8 else .25)              # half of the feet down. Of four: two, a half each. Of six: three, and the one that is alone on its side carries a half. Of eight: four, a quarter each
    needs, has = foot * arm * 100, moves(s) / KG_CM
    return dict(share=.5 if n < 8 else .25, aim=2 if out.get("feet") else 3, foot=round(foot, 2), arm=round(arm, 3), needs=round(needs, 1), servo=round(has, 1), times=round(has / needs, 1))


def by_hand_says(h, side):
    return (f"By hand: in a step one foot carries up to {'half' if h['share'] == .5 else 'a quarter'} of the weight, {h['foot']:.2f} kg, and stands {cm(h['arm'])} from the servo that {'lifts it' if side else 'works hardest'}"
            f"{'' if side else ', further in a long step'}. That takes {h['needs']:g} kg cm. The servo has {h['servo']:g}, {h['times']:g} times as much. "
            + ("That is a fair margin." if h["times"] >= h["aim"] else ("That is too little. " if h["times"] < 1 else "") + f"Aim for {'2 to 3' if side else 'at least 3'} times: copies are often weaker than the listing, and a servo near its limit overheats."))


def what_weighs(r):
    """Where the kilograms are, and what is left for body, battery, electronics and load."""
    x = weights(r)
    return x and dict(servos=round(x["servos"], 2), legs=round(x["limbs"], 2), left=round(max(0, x["trunk"]), 2))


def to_change(out, level, hand, s):
    """One change at a time that would get this robot to "worth a try", or at least on its feet: sizes and weights that the chart has already simulated, and the strength of a servo with a margin of
    two (three for legs under the body, whose lever grows in a step), with names from our table. Nobody has simulated those servos here: run them. level: on a supply that keeps its volts."""
    if level == "race" or out["posts"]:
        return []
    key, rows, mass, m = "feet" if "feet" in out else "leg", [], out["mass"], out["max_kg"]
    for limit, then in (("race", "race"), ("holds", "doubtful"))[:1 if level == "doubtful" else 2]:
        fits = [c[key] for c in out["chart"] if c[key] < .999 * out[key] and (c[limit] or 0) >= mass]
        if fits and not (rows and rows[0]["to"] == max(fits)):
            rows.append(dict(change=key, to=max(fits), then=then))
    for limit, then in (("race", "race"), ("holds", "doubtful")):
        if m[limit] and m[limit] < mass:
            rows.append(dict(change="weight", to=math.floor(100 * m[limit]) / 100, then=then))
            break
    if hand:
        want, bus = hand["aim"] * hand["needs"], bool(s.get("bus"))
        fits = lambda x: moves(x) / KG_CM >= want * (1 + out["servos"] * (x["mass"] - s["mass"]) / mass)         # a heavier servo has itself to carry too
        for kind in dict.fromkeys((s.get("class"), "mini", "standard")):         # first what fits into the same place
            names = [n for n, x in sorted(SERVOS.items(), key=lambda q: -q[1]["seen"]) if x.get("class") == kind and bool(x.get("bus")) == bus and fits(x)]
            if names:
                break
        rows.append(dict(change="servo", to=round(want, 1), names=sorted(names[:3], key=lambda n: moves(SERVOS[n]))))
    return rows


def change_says(rows):
    words, then = [], dict(race="walking is worth a try", doubtful="it stands")
    for x in rows:
        words.append({"feet": lambda: f"feet {cm(x['to'])} out or closer ({then[x['then']]})", "leg": lambda: f"legs of {cm(x['to'])} or shorter ({then[x['then']]})",
                      "weight": lambda: f"{x['to']:.2f} kg or less ({then[x['then']]}, at the edge)",
                      "servo": lambda: f"servos that really give {x['to']:g} kg cm" + (f", such as {', '.join(x['names'])}: only the sum by hand says so, run them here too" if x["names"] else ": we know none of that kind")}[x["change"]]())
    return "One of these would change it: " + "; ".join(words) + "."


def test_one(r, out, s):
    """How to test one servo before somebody buys them all: weight, arm, time and what counts as passed. None if they have tested theirs. The long form is in parts.md, see `servo_test_steps`."""
    if s.get("tested"):
        return None
    has = moves(s) / KG_CM
    arm = next((c for c in (4, 5, 6, 8, 10, 12, 15, 20, 25) if 1000 * has / c <= 1600), 25)
    grams = lambda kg_cm: f"{int(float(f'{1000 * kg_cm / arm:.2g}'))} g"
    hold = out["load"] * s["torque"] / KG_CM
    name = s["name"] if s["name"] in SERVOS else ""
    return (f"Clamp it to a table edge, shaft level, with a stick on its horn, on the volts of the robot. Hang {grams(has)} at {arm} cm: it should lift that from just below level to above it. Start with half, and do not let it "
            f"push against a weight it cannot move for more than two seconds." + (f" Then {grams(hold)} at the same place for 10 minutes, stick level: that is what it holds while the robot stands. Warm is fine, too hot to touch is not." if .05 < out["load"] < 1 else "")
            + f" Lifts less? Count with what it did lift: --servo \"{(name + ' ' + grams(.7 * has)).strip()} at {arm} cm\".")


NOT_COUNTED = "Only the servos are counted. Give the controller its own converter or battery, with ground joined: a dip that servos survive can restart a Raspberry Pi, an ESP32 or an Arduino."


def supplies_for(s, count, power):
    """Supplies of several kinds for these servos, each put through the same check: for whoever has none yet, or wants no LiPo. The dangerous and the too weak ones are left out."""
    if not power or not s.get("volts"):
        return []
    volts, amps = to_buy(s, power)["volts"], next((a for a in (3, 5, 8, 10, 15, 20, 25, 30, 40, 60) if a >= power["regulator"]), None)
    if not amps:
        return []
    mah = lambda cells: max(1000, math.ceil(amps * 1.2 * volts / (3.6 * cells) / 10 / .5) * 500)       # as in power_check
    bec, rows = f"{volts:g} V {amps} A BEC", []
    for text in (f"3S LiPo {mah(3)} mAh 25C, {bec}", f"2S LiPo {mah(2)} mAh 25C, {bec}", f"2S LiPo {mah(2)} mAh 25C", f"3S LiPo {mah(3)} mAh 25C", f"{1.2 * max(4, round(volts / 1.2)):g} V NiMH pack 3300 mAh, sub-C",
                 f"7.2 V NiMH pack 3300 mAh, sub-C, {bec}", f"9.6 V NiMH pack 3300 mAh, sub-C, {bec}", f"3S LiFe {mah(3)} mAh 20C, {bec}", f"three 18650 25R 2500 mAh, {bec}", f"{volts:g} V {amps} A adapter"):
        sup = find_supply(text)
        c = sup and power_check(sup, s, count, power)
        if c and c["verdict"] in ("ok", "tight"):
            m = minutes_of(c["walk"]["range"]["minutes"], c["most"]["walk"]["range"]["minutes"])
            rows.append(dict(supply=text, verdict=c["verdict"], walks=f"{m[0]} to {m[1]} minutes" if m else "on a cable"))
    return sorted(rows, key=lambda x: x["verdict"] != "ok")[:6]


def minutes_of(few, many):
    """How long it walks, from the upper end of the amps to the lower one: [least, most], or None. few, many: the ranges at the lower and at the upper end."""
    return few and [round((many or few)[0]), round(few[1])]


def supply_asked(text):
    """--power as somebody typed it -> (the text in order, what it means), (text, None) if nothing was said."""
    power = re.sub(r"(?i)(\d) ?(aaa?)s?\b", r"\1 \2", text or "")           # "4AA", "4 AAs"
    supply = find_supply(power)
    if text and not supply:
        raise Problem(f"we cannot read the supply {text!r}, and that is not an all-clear. Name the kind, cells or volts, amps or mAh, and what sits between, like "
                      '"4 AA", "2S LiPo 2200 mAh 25C, 6 V 10 A BEC", "two 18650, 5 A buck", "5 V 3 A adapter", "power bank"')
    return power, supply


def body_asked(a, base, own):
    """The robot that `limits` or `diagnose` is asked about: base (own: from a file) with the servo, leg, feet and weight of the arguments. source: its robot.json. built: what
    is known of it if somebody published it. total: the weight that was asked for, with what it carries, or None. light: what servos and legs weigh, if that is more than the total.
    every: all links of a leg as a multiple of upper plus lower."""
    carry = getattr(a, "carry", None)
    for value, least, most, what in ((a.leg, .01, 2, "--leg is in meters: 14 cm is 0.14"), (a.weight, .02, 200, "--weight is the total in kilograms: 900 g is 0.9"), (a.feet, .005, 1.5, "--feet is in meters: 12 cm is 0.12"),
                                     (carry, .001, 200, "--carry is in kilograms, on top of the robot: a phone is 0.2")):
        if value is not None and not least < value < most:
            raise Problem(f"{what}, got {value:g}")
    if a.feet and not spread(base.source):
        raise Problem("--feet is for legs that stand out to the side: hexapods, spiders, crab, lizard. This one has its legs under the body: give --leg")
    built, ref = None if own else preset(base.name), servo_from_text(a.servo) if a.servo else None
    source = fitted(base.source, ref) if ref and not own and not built else base.source
    # people measure upper plus lower leg; the tool counts every link. First servo and leg, then the feet, then the weight: each step changes what the next one starts from
    every = leg_length(source) / upper_lower(source)
    source, _ = sized(source, ref, None, a.leg and a.leg * every)
    source = feet_at(source, a.feet) if a.feet else source
    total = (a.weight or Robot(source).mass) + carry if carry else a.weight
    source, light = sized(source, None, total)
    return types.SimpleNamespace(source=source, built=built, light=light, every=every, total=total)


def too_light(total, light):
    return f"{total:g} kg in all is not possible: servos and legs alone weigh {light:.2f} kg. The answer is for that, without any body or battery."


def print_json(out):
    # small lists and entries on one line: an agent pays for every line it reads. No string holds a line break, so only the space between things goes
    print(re.sub(r"([\[{])\n\s+([^\[\]{}]*?)\n\s*([\]}])", lambda m: m[1] + re.sub(r"\n\s*", " ", m[2]) + m[3], json.dumps(out, indent=1)))


def limits_ask(a, chart=True):
    """Everything that `limits --json` prints, from the arguments of the command. The keys: references/limits.md. chart=False: without other sizes and what hangs on them, in half the time."""
    if Path(a.robot).suffix.lower() in (".xml", ".urdf", ".mjcf"):
        raise Problem("limits reads a robot.json or a built-in name. In a MuJoCo or URDF file it is not clear what is leg, servo or trunk. For the file itself: `exam FILE controller.py --servo NAME` with its own "
                      "controller, `walk FILE --servo NAME` without one. For weight, amps and battery: the nearest built-in body with --weight and --leg or --feet")
    base, own = load_robot(a.robot), Path(a.robot).is_file()
    power, supply = supply_asked(a.power)
    if a.count is not None and (not supply or not 1 <= a.count <= base.nu):
        raise Problem(f"--count says how many of the {base.nu} servos the supply of --power feeds: 1 to {base.nu}, and only together with --power")
    body = body_asked(a, base, own)
    source, built, light, every = body.source, body.built, body.light, body.every
    feet, r = spread(source), Robot(planted(source))
    legs, bare = [leg_length(source)] if feet or not chart else None, r.mass - weights(r)["trunk"]       # legs out to the side get a chart of their own
    out = limits_fed(r, supply, legs, a.threads, count=a.count) if supply else dict(limits(r, None, legs, a.threads), power=quick_power(r, threads=a.threads))
    s = next(v for v in r.servos.values() if v["name"] == out["servo"])
    out.update(leg=round(out["leg"] / every, 4), lever=round(lever(r, out["joint"]), 3), chart=[dict(c, leg=round(c["leg"] / every, 4)) for c in out["chart"]])
    if feet:
        here = dict(feet=round(feet, 4), **out["max_kg"], bare=round(bare, 3))
        out.update(feet=round(feet, 4), chart=feet_chart(source, here, a.threads) if chart else [here])
    if not supply and not s.get("bus") and (s.get("volts") or 0) > 5.4:  # 5 V supplies are as common as 6 V ones
        five = under_load(find_supply("5 V 90 A supply"), s, 1, .01)["strength"]
        out["at_5_volts"] = dict(strength=five, level=fed_level(out, five, five), holds=round(holds_at(out["copies"], five), 3))
    ours = [] if own or built else [k for k, x in (("weight", a.weight), ("feet", a.feet) if feet else ("leg length", a.leg)) if not x]
    hand, weighs, fed = by_hand(r, out, s), what_weighs(r), out.get("supply") or {}
    change = to_change(dict(out, servos=r.nu), fed.get("alone", out["level"]), hand, s) if chart else []
    tell = limits_tell(out, r.nu, s.get("volts"), bare, len(r.feet))
    if hand:                                                 # what everybody can check comes before what only the simulation says, and after the dangers and the supply
        tell.insert(len(fed.get("dangers") or []) + (len(supply_says(fed)) if fed.get("verdict") else 0), by_hand_says(hand, bool(feet)))
    more = []
    if weighs and not light and (a.weight or own) and weighs["servos"] + weighs["legs"] > .5 * out["mass"]:
        more.append(f"Of the {out['mass']:.2f} kg the {r.nu} servos weigh {weighs['servos']:.2f} kg and the legs about {weighs['legs']:.2f}: {weighs['left']:.2f} kg are left for body, battery and electronics. Is that enough?")
    if a.carry:
        more.append(f"The {a.carry:g} kg that it carries are part of the {out['mass']:.2f} kg and sit in the middle of the body. A long or tall load tips it sooner: only `walk` with the load drawn into the body shows that.")
    if change:
        more.append(change_says(change))
    if supply:
        more += [f"Counted for {a.count} of the {r.nu} servos on this supply. The rest needs its own, with ground joined."] * bool(a.count and a.count != r.nu) + [NOT_COUNTED]
    out["says"] = ([too_light(body.total, light)] if light else []) + tell + more + [f"{OURS[k][0]} is ours, not yours. If you know it, give {OURS[k][1]}." for k in ours]
    out = dict(robot=r.name, servos=r.nu, says=out.pop("says"), **out, ours=ours, by_hand=hand and {k: v for k, v in hand.items() if k not in ("share", "aim")}, weighs=weighs, change=change, servo_numbers=servo_numbers(s), test_one=test_one(r, out, s))
    if fed.get("verdict"):
        fed.update(count=a.count or r.nu, minutes=minutes_of(fed["walk"]["minutes"], fed["most"]["walk"]["minutes"]))
    if out["power"]:
        part = for_count(out["power"], (a.count or r.nu) / r.nu)
        out["buy"] = to_buy(s, part, fed)
        out["supplies"] = supplies_for(s, a.count or r.nu, part) if chart else []
        out["real"] = [{k: x[k] for k in ("n", "servo", "runs", "who", "url")} for x in real_robots(s, r.nu)]
    if built:
        out["published"] = {k: built[k] for k in ("project", "note", "differs", "builders")}
    if not own:
        out["link"] = ask_link(r.name, s, body.total, a.leg and a.leg * every, power, a.feet, a.count != r.nu and a.count)
        if a.leg and every > 1.005:
            out["link_leg"] = f"The link counts every piece of the leg, also the short one at the hip: {cm(a.leg * every)} there are your {cm(a.leg)}."
    return out


def servos_asked(text):
    """--servo with several: "SG90, MG90S or 20kg". A comma inside "MG996R 1,5 kg at 10 cm" separates nothing."""
    return [x for x in re.split(r"(?i)\s*(?:,(?!\d+ ?(?:g|kg|oz|lb)\s*(?:at|@|x)\b)|;|\bor\b|\bvs\.?(?= ))\s*", text or "") if x]


def compare_ask(a, names):
    """The same question for several servos, one line for each."""
    if len(names) > 8:
        raise Problem(f"at most eight servos at a time, got {len(names)}")
    rows, ours, seen = [], [], set()
    for name in names:
        out = limits_ask(argparse.Namespace(**{**vars(a), "servo": name}), chart=False)
        if out["servo"] in seen and not out["servo_numbers"]["basis"] == "yours":
            continue
        seen.add(out["servo"])
        n, fed, size = out["servo_numbers"], out.get("supply") or {}, "feet" if "feet" in out else "leg"
        ours = out["ours"]
        rows.append({"servo": out["servo"], "kg_cm": n["kg_cm"], "volts": n["volts"], "basis": n["basis"], "mass": out["mass"], size: out[size], "level": fed.get("level", out["level"]), "load": out["load"], "gets_up": out["gets_up"],
                     "max_kg": None if out["posts"] else out["max_kg"], "times": out["by_hand"] and out["by_hand"]["times"], "walk_amps": out["power"] and out["power"]["walk"], "stall_amps": out["power"] and out["power"]["stall"],
                     **({"supply": fed["verdict"]} if fed else {})})
    says = [f"times: how much stronger the servo is than the sum by hand asks for. Aim for {'2 to 3' if 'feet' in rows[0] else 'at least 3'}. The limits in kg are edges, no targets.",
            "basis says how sure the strength is: measured, similar, listed (only the seller says so) or yours."]
    if ours and len({(x["mass"], x.get("feet", x.get("leg"))) for x in rows}) > 1:
        says.append(f"Not the same robot in every line: without --weight and {'--feet' if 'feet' in rows[0] else '--leg'} it comes in a size of ours that fits the servo, small on 9 g servos and larger on standard ones, and heavier servos make it heavier.")
    if any((x["times"] or 0) >= 2 for x in rows):
        says.append("For servos much stronger than the robot needs, the amps for walking are on the high side: they count as a fixed share of the stall current, whatever the load. A supply that gets 'no' for such a servo may do.")
    return dict(robot=out["robot"], servos=out["servos"], compare=rows, ours=ours, says=says)


def cmd_limits(a):
    names = servos_asked(a.servo)
    if len(names) > 1:
        out = compare_ask(a, names)
        if a.json:
            print_json(out)
            return 0
        kg = lambda x: "-" if x is None else f"{x:.2f} kg"
        print(f"{out['robot']} on {out['servos']} servos of each kind\n\n{'servo':<16}{'strength':>12}{'basis':>10}{'weight':>9}{'size':>9}{'holds':>10}{'edge':>10}{'times':>7}{'walking':>16}   says")
        for x in out["compare"]:
            m = x["max_kg"] or dict(holds=None, race=None)
            print(f"{x['servo']:<16}{x['kg_cm']:>6g} kg cm{x['basis']:>10}{kg(x['mass']):>9}{cm(x.get('feet', x.get('leg'))):>9}{kg(m['holds']):>10}{kg(m['race']):>10}{x['times'] or '-':>7}{amps_text(x['walk_amps']) if x['walk_amps'] else '-':>16}   {LEVELS[x['level']]}"
                  + (f"; supply: {x['supply']}" if x.get("supply") else ""))
        print("", *(f" - {t}" for t in out["says"]), sep="\n")
        return 0
    out = limits_ask(a)
    if a.json:
        print_json(out)
        return 0
    n, x, kg = out["servo_numbers"], "feet" if "feet" in out else "leg", lambda x: "   -   " if x is None else f"{x:4.2f} kg" if x < 100 else f"{x:4.0f} kg"
    if "published" in out:
        print(out["published"]["note"], *(f"\n - A builder with {b['servo']}: {b['says']} {b['url']}" for b in out["published"]["builders"]), sep="", end="\n\n")
    print(f"{out['robot']}: {out['servos']}x {out['servo']}, {out['mass']:.2f} kg in all, " + (f"feet {cm(out['feet'])} out" if x == "feet" else f"legs {cm(out['leg'])}"))
    print(f"Servo strength: {n['kg_cm']:g} kg cm ({n['moves']:g} N*m){'' if not n['volts'] else ' at %g V' % n['volts']}, {n['says']}\n")
    print(*(f" - {t}" for t in out["says"]), sep="\n")
    if not out["posts"]:                                     # else these limits would only say how strong the drawing is
        print(f"\n{'feet out' if x == 'feet' else 'legs':>10}{'holds':>12}{'worth a try':>15}")
        for c in out["chart"]:
            print(f"{c[x] * 100:7.0f} cm{kg(c['holds']):>12}{kg(c['race']):>15}{'   this robot' if c[x] == out[x] else ''}")
        print(f"\nIf the servos are cheap or fake ones, with less strength:\n{'strength':>10}{'holds':>12}{'worth a try':>15}")
        for c in out["copies"]:
            print(f"{c['strength']:10.0%}{kg(c['holds']):>12}{kg(c['race']):>15}")
    p, s = out["power"], out.get("supply")
    if p:
        print(f"\nCurrent: {amps_text(p['stand_range'])} standing, {amps_text(p['walk'])} walking, {amps_text(p['peak'])} at the hardest moment, {p['stall']:g} A with all servos stalled at {p['volts']:g} V.")
        print(f"Regulator: {out['buy']['volts']:g} V, at least {out['buy']['amps']:g} A, for {p['cells']} or more lithium cells in a row. {out['buy']['note']}")
        print(*(f"Real robot: {x['n']} {x['servo']} on {x['runs']} ({x['who']}, {x['url']})" for x in out["real"]), sep="\n")
        if s and s["verdict"] in ("ok", "tight") and s["minutes"]:
            print(f"On this battery it walks about {s['minutes'][0]} to {s['minutes'][1]} minutes.")
        print(*(f" - {t}" for t in p["notes"]), sep="\n")
    if s and s["verdict"]:
        print(f"\nSupply: {s['read']}: {dict(ok='should do', tight='tight', no='too weak', danger='DO NOT CONNECT THIS')[s['verdict']]}")
        for k, what in (("stand", "standing"), ("walk", "walking"), ("peak", "at the hardest moment"), ("start_up", "all servos start at once")):
            u, v = s[k], s["most"].get(k, s[k])                          # what it takes at least, and at most
            if k == "peak" and s["walk"]["shuts_down"]:
                continue                                                 # a converter may hold a tenth of a second longer: no comfort if it gives up while it walks
            left = "it gives up, the servos reset" if u["shuts_down"] else "it may give up" if v["shuts_down"] else "{:.1f} to {:.1f} V at the servos, {:.0%} to {:.0%} of their strength".format(v["volts"][0], u["volts"][1], v["strength"][0], u["strength"][1])
            print(f"{what:>26}{amps_text(for_count(p, s['count'] / out['servos']).get(dict(stand='stand_range').get(k, k)) or [u['amps']] * 2):>14}   {left}")
        for title, lines in (("What helps, best first:", s["fix"]), ("What we assumed:", s["unsure"]), ("Also named, ask for each by itself:", s["others"])):
            if lines:
                print(title, *(f"\n - {t}" for t in lines), sep="")
    if out.get("supplies"):
        print("\nSupplies that pass the same check for these servos (tight: with a good and full one):", *(f" - {x['supply']}: {x['verdict']}, walks {x['walks']}" for x in out["supplies"]), sep="\n")
        print("Every battery needs a fuse close to its plus side and a charger for its kind.")
    if out["test_one"]:
        print(f"\nTest one servo before you buy them all: {out['test_one']}")
    if "link" in out:
        print(f"\nThe same question on the page, with the robot in 3D: {out['link']}" + (f"\n{out['link_leg']}" if "link_leg" in out else ""))
    print("\nOnly standing was simulated, and no robot has been built from this yet. Whether it walks: `walk`.")
    return 0


# What people say, instead of our six names. The first line that fits is the answer, the others are named: what can burn goes first, "one leg shakes" is a matter of that leg
NOT = r"(?:(?:ca|could|does|do|did|will|wo|is|are)n'?t|(?:can|could|does|do|did|will|is|are) ?not)"
SAID = (
    ("hot", r"hot|heat\w*|overheat\w*|warm\w*|smok\w+|burn\w*|melt\w*|fire|flames?|sparks?|smell\w*|swell\w*|swollen|puffy|explod\w+"),
    ("one_leg", r"(?:legs?|feet|foot|knees?|shoulders?|hips?) (?:\w+ ){0,3}?(?:do(?:es)?n'?t|do(?:es)? not|won'?t|will not|hardly|barely) (?:\w+ ){0,2}?(?:lift|raise|bend|follow|come up|go up)(?! (?:it|itself|the (?:body|robot|trunk)|its (?:body|weight)|up)\b)|"
     r"drag(?:s|ging)? (?:its |the |their |a |one |my )?(?:\w+ )?(?:legs?|feet|foot|toes?)|(?:legs?|feet) (?:\w+ ){0,2}?drag\w*|one[ _](?:\w+ ){0,3}(?:leg|servo|knee|hip|foot|joint|side)|one of (?:the|its|my) (?:\w+ )?(?:legs|servos|knees|hips|feet|joints)|single (?:leg|servo)|a (?:leg|servo)|(?:leg|servo) (?:number |no )?\d+|"
     r"(?:front|rear|back|hind|middle|mid|left|right) (?:leg|knee|hip|foot|side)|(?:wrong|other|opposite) (?:direction|way)|limp(?:s|ing)?"),
    ("resets", rf"re-?set\w*|re-?boot\w*|re-?start\w*|brown ?-?out\w*|(?:shut|switch|turn|cut|power)(?:s|es|ing|ting|ning)? (?:\w+ )?(?:off|down|out)|(?:lose|loose)s? (?:the |its |my |all )?(?:servos?|power|connection|signal)|"
     rf"disconnect\w*|crash(?:es|ed)? (?:the )?(?:esp32|arduino|pi|controller|board)|freez\w+|froze|hangs?|drops? out|(?:servos?|legs?|it|everything) (?:just )?(?:stops?|goes dead)|stop(?:s|ped)? (?:responding|working|moving)|"
     rf"{NOT} (?:move|moving|respond\w*|react\w*)|not (?:moving|responding)|nothing (?:moves|happens)|dies?|died|dead"),
    ("sinks", rf"sink\w*|sank|collaps\w+|sag\w*|squat\w*|buckl\w+|give(?:s|ing)? (?:way|out|in)|gave way|{NOT} (?:\w+ ){{0,3}}?(?:stand\w*|get(?:ting)? up|lift\w*|rise|raise\w*|hold\w*|carry\w*|support\w*|push\w*)|"
     r"(?:unable to|fails? to|struggles? to|hardly|barely|too weak to|not (?:able|strong enough) to) (?:\w+ ){0,2}?(?:stand\w*|get up|lift\w*|rise|raise|hold\w*|carry|support\w*|push\w*)|too heavy|weak\w*|not strong enough|"
     r"go(?:es|ing)? down|belly|(?:lies|lays|drops?|down) (?:\w+ ){0,2}?(?:floor|ground)|(?:legs?|knees?) (?:\w+ )?(?:fold|bend|splay|spread|slide)\w*"),
    ("falls", rf"fall(?:s|ing)?|fell|tip(?:s|ping)?|toppl\w+|trip(?:s|ping)?|stumbl\w+|stagger\w*|balanc\w+|unstable|drift\w*|slip\w*|circles?|crooked|sideways|"
     rf"(?:walk|gait)\w* (?:\w+ ){{0,2}}?(?:bad\w*|poor\w*|wrong\w*|wobbl\w+|unsteady|strange\w*|weird\w*|slow\w*)|(?:bad|poor|wobbly|strange|weird) (?:walk|gait)\w*|wobbl\w+ (?:\w+ ){{0,3}}?walk\w*|{NOT} (?:\w+ ){{0,2}}?walk\w*"),
    ("shakes", r"shak\w+|jitter\w*|twitch\w*|trembl\w+|tremors?|vibrat\w+|jerk\w*|wobbl\w+|oscillat\w+|buzz\w*|hum(?:s|ming)?|whin(?:es|ing)|hunt(?:s|ing)|spasm\w*|erratic\w*|random\w*|crazy|by (?:itself|themselves)|glitch\w*|nervous\w*"),
)
# "does not get hot" names no symptom, and "falls when it lifts a leg" is not about one leg
NOT_SAID = (rf"\b(?:{NOT}|no|not|never|without)(?: (?:get(?:s|ting)?|any|really|even|too|very|it|a))* (?:hot|warm|smok\w+|burn\w*|heat\w*|overheat\w*|shak\w+|jitter\w*|twitch\w*|re-?set\w*|re-?boot\w*|fall\w*|sink\w*|collaps\w*|dead)\b|"
            r"\b(?:lift|rais|mov|swing|pick)\w*(?: up)? (?:a|one|any|each) (?:leg|foot)\b")


def symptom_in(text):
    """What somebody says about a robot that misbehaves -> our names for it, the one to work on first: "collapses" -> ["sinks"], "jitters and gets hot" -> ["hot", "shakes"]."""
    t = re.sub(r"\s+", " ", re.sub(r"[\u2018\u2019`]", "'", str(text)).lower()).strip()
    exact = next((k for k, s in SYMPTOMS.items() if t.replace("-", "_").replace(" ", "_") == k or t == s["label"]), None)
    if exact:
        return [exact]
    t = re.sub(NOT_SAID, " ", t)
    return [k for k, words in SAID if re.search(rf"\b(?:{words})\b", t)]


def yes_no(text):
    """The answer to a question of the fault finder."""
    answer = dict(yes=True, y=True, true=True, no=False, n=False, false=False).get(str(text).strip().lower())
    if answer is None:
        raise argparse.ArgumentTypeError(f"{text!r}: answer yes or no; if nobody can tell, leave it out and use --skip")
    return answer


def fact_named(text):
    """--skip takes a question by its option or by its name: "weight", "--volts-standing", "lifted_ok"."""
    k = text.strip().lstrip("-").replace("-", "_").lower()
    k = dict(power="supply", battery="supply", weight="weight_known", leg="leg_known", feet="leg_known", volts="volts_standing").get(k, k)
    if k not in ASK:
        raise Problem(f"--skip {text!r}: no such question. There are {', '.join(v[3].split()[0][2:] for v in ASK.values())}")
    return k


TRIED = dict(battery="supply", batteries="supply", cells="supply", adapter="supply", power="supply", converter="regulator", buck="regulator", bec="regulator", ubec="regulator", weight="overload", legs="overload", feet="overload", ground="signal", servos="servo",
             calibration="horn", horns="horn", program="code", sketch="code", plugs="cable", cables="cable", controller="brain", breadboard="wires")


def tried_named(text):
    """--tried takes a cause by its id or by what somebody bought: "regulator", "bigger buck converter"."""
    words = re.findall(r"[a-z]+", text.lower())
    k = next((TRIED.get(x, x) for x in words if TRIED.get(x, x) in CAUSES), None)
    if not k:
        raise Problem(f"--tried {text!r}: name what was changed: {', '.join(CAUSES)}")
    return k


def diagnose_ask(a):
    """Everything that `diagnose --json` prints, from the arguments of the command. The keys: references/diagnose.md."""
    said = symptom_in(a.symptom)
    if not said:
        raise Problem(f"we do not know the symptom {a.symptom!r}. Take the nearest: " + ", ".join(f"{k} ({s['label']})" for k, s in SYMPTOMS.items()))
    symptom, notes, base, own, s = said[0], [], None, False, None
    for k in ("volts_rest", "volts_standing", "volts_battery"):
        v = getattr(a, k)
        if v is not None and not 0 <= v <= 30:
            raise Problem(f"--{k.replace('_', '-')} is what the multimeter shows, in volts from 0 to 30, got {v:g}")
    if a.count is not None and not 1 <= a.count <= 60:
        raise Problem(f"--count is the number of servos, 1 to 60, got {a.count}")
    power, supply = supply_asked(a.power)
    body = weighed = check = quick = None
    if a.robot:
        base, own = load_robot(a.robot), Path(a.robot).is_file()
        if isinstance(base.source, dict):
            body = body_asked(a, base, own)
        elif a.weight or a.leg or a.feet:
            raise Problem("--weight, --leg and --feet change a robot.json or a built-in body. A MuJoCo or URDF file has its own numbers")
        else:
            notes.append("From a MuJoCo or URDF file we cannot see what is leg, servo or trunk, so the load on the servos was not worked out.")
    elif a.weight or a.leg or a.feet:
        raise Problem("--weight, --leg and --feet say nothing without the body: name the nearest one, such as dog, hexapod or spider12")
    else:
        notes.append("Without a body the load on the servos was not worked out. Name the nearest one, such as dog, hexapod or spider12.")
    # a built-in body has servos of ours. Nobody said that these are the person's, so we count with none
    known, r, feet = bool(a.servo or body and (own or body.built)), None, None
    if known and body:
        r, feet = Robot(planted(body.source)), spread(body.source)
        try:                                     # the servos alone, on a supply that keeps its volts: what the supply does is a cause of its own
            weighed = limits(r, None, [leg_length(body.source)], a.threads)
            weighed["leg"] = round(feet or weighed["leg"] / body.every, 4)
        except Problem as e:
            notes.append(f"The load on the servos was not worked out: {e}.")
        if body.light:
            notes.append(too_light(body.total, body.light))
    elif known and base:                                                    # a MuJoCo or URDF file
        r = load_robot(a.robot, servo_name=servo_from_text(a.servo))
    if r:
        names = [r.servos[n]["name"] for n in r.names]
        s, quick = r.servos[r.names[names.index(max(names, key=names.count))]], quick_power(r, threads=a.threads) if supply and weighed else None
    elif a.servo:
        s = servo(servo_from_text(a.servo))
    joints = base.nu if base else None
    count, blind = a.count or joints, not s and (supply or a.volts_rest is not None or a.volts_standing is not None)
    if blind:
        notes.append("Which servos? Without --servo we could not check whether they get too many volts or too few amps. That is not an all-clear.")
    elif supply and not count:
        raise Problem("how many servos does this supply feed? Give --count, or name the body first")
    elif supply and not (s.get("volts") and stall_amps(s)[0]):
        notes.append("The volts or amps of this servo are not known, so nobody can say what this supply does to it. That is not an all-clear.")
    elif supply:
        check = power_check(supply, s, count, for_count(quick, count / joints) if quick else None)
        if volts_limit(s)["basis"] == "estimate" and not check["dangers"]:
            notes.append(f"We found no safe source for the most volts of {s['name'] if s['name'] in SERVOS else 'this servo'} and count {volts_limit(s)['volts']:g} V. Look it up before you connect anything stronger.")
    if a.count and joints and a.count != joints:
        notes.append(f"Amps and volts are for {a.count} servos, the load is that of this body with {joints}.")
    facts = {k: getattr(a, k) for k in ("volts_rest", "volts_standing", "volts_battery", "lifted_ok", "alone_ok", "swap_follows", "touch_stops", "brain_ok", "at_once")}
    facts.update(servo=s, count=count, supply=supply, weight_known=bool(a.weight or own), leg_known=bool(a.leg or a.feet or own), skip=[fact_named(x) for part in a.skip or () for x in part.split(",") if x.strip()])
    if not body:                                 # without a body these two would change nothing
        facts["skip"] += ["weight_known", "leg_known"]
    v = facts["volts_standing"]
    if v is not None and not s and facts["volts_rest"] is None:              # 4 V is much for one servo and little for another
        facts.update(volts_standing=None, volts_battery=None, skip=facts["skip"] + ["volts_standing"])
        notes.append(f"{say(v)} V under load can be enough or far too few. To judge it we need --servo, or --volts-rest: the volts at the same plug with no load on the legs.")
    P = check and {**check, **check["most"]}
    rows, ask = diagnose(symptom, weighed, P, facts), next_question(symptom, weighed, P, facts)
    for x in rows:
        x["why"] = rough(x["why"], moment_in(x["why"], P))
        if feet:                                 # what counts here is how far out the feet stand, not how long the leg is
            for old, new in ((r" and [\d.]+ cm legs", f" with its feet {cm(feet)} out"), ("The leg length is our guess", "How far out the feet stand is our guess"),
                             ("Weight and leg length are", "Its weight and how far out its feet stand are")):
                x["why"] = re.sub(old, new, x["why"])
            x["fix"] = x["fix"].replace("Shorter legs or", "Feet closer to the body or").replace("At this leg length", "With its feet that far out")
        if weighed and weighed["posts"]:         # its servos hardly work while it stands: no number, and no comfort
            x["why"] = re.sub(r" The hardest working servo .*? is fine\.", " Its legs stand like posts, so the servos carry almost nothing while it stands. That says nothing about walking.", x["why"]).replace(
                " So strength is probably not the reason.", "")
    tried = [tried_named(x) for part in a.tried or () for x in part.split(",") if x.strip()]
    still = [k for k in dict.fromkeys(tried) if any(x["id"] == k and x["weight"] > .71 for x in rows)]           # new cells of the same kind prove nothing where our numbers say that they are too weak
    tried = [k for k in dict.fromkeys(tried) if k not in still]
    names = lambda ids: "; ".join(CAUSES[k]["name"][0].lower() + CAUSES[k]["name"][1:] for k in ids)
    if still:
        notes.append(f"Changed already, but the numbers still speak for it: {names(still)}. If what you named is still the old one, name the new one.")
    if tried:                                    # they changed it, and it still happens: the next ones move up. .26: what speaks against a cause stays below
        for x in rows:
            x["first"] = x["danger"] or x["first"] and x["id"] not in tried
        for x in rows:
            if sum(y["first"] for y in rows) < 3 and x["id"] not in tried and x["weight"] > .26:
                x["first"] = True
        same = "The same low volts can come from here. The test tells them apart."          # said of a cause above it, which may have moved down
        x = next((x for x in rows if x["first"] and not x["danger"] and " V " in x["why"] or x["first"] and x["why"] == same), None)
        if x and x["why"] == same:
            x["why"] = next((y["why"] for y in rows if y["id"] in tried and y["why"] != same), same)
        notes.append(f"Changed already, and it still happens: {names(tried)}. So it is not that alone.")
    strip = lambda x: {k: x[k] for k in ("id", "cause", "why", "test", "fix")}
    dangers, causes = [strip(x) for x in rows if x["danger"]], [strip(x) for x in rows if x["first"] and not x["danger"]]
    if blind and "servo" not in facts["skip"]:                               # not in the order of the page, where a servo is always chosen: too many volts are a danger, and only the servo tells
        ask = dict(fact="servo", ask=ASK["servo"][0], how=ASK["servo"][1])
    if ask:
        ask["option"] = ASK[ask["fact"]][3]
        if ask["fact"] == "leg_known":           # as people measure it, and as `limits` wants it
            ask.update(dict(ask="How far out do its feet stand?", how="Measure along the floor, from a foot to the servo that lifts its leg.", option="--feet METERS") if spread(body.source) else
                       dict(how="Upper plus lower leg, from the servo that lifts it to the foot."))
        if any(ask["how"][:60] in x["test"] for x in causes):
            ask["how"] = "Measure as in the test above."
        ask["skip"] = "--skip " + ask["option"].split()[0][2:]
    before = SYMPTOMS[symptom]["before"] or ("Switch the robot off, and leave it off until the danger below is fixed." if dangers else None)
    if weighed and symptom in ("sinks", "falls", "hot"):
        notes.append(f"Here its feet stand {cm(feet)} out from the servos that lift them; further out they need stronger servos." if feet else
                     "Here its feet stand under the body; further out they need stronger servos.")
    if body and body.built and not a.servo:
        notes.append(f"We took {s['name']}, the servo of the published robot. Yours are others? Give --servo.")
    out = dict(symptom=symptom, label=SYMPTOMS[symptom]["label"], also=said[1:], robot=base.name if base else None, servo=s and s["name"], count=count, before=before, dangers=dangers, causes=causes,
               others=[x["cause"] for x in rows if not x["danger"] and not x["first"]], question=ask)
    if weighed:
        out["limits"] = {k: weighed[k] for k in ("level", "load", "joint", "mass", "leg", "max_kg")}
        if feet:
            out["limits"]["feet"] = out["limits"].pop("leg")
        if weighed["posts"]:                     # then the kilograms say nothing about the servos
            out["limits"].pop("max_kg")
        out["limits"]["ours"] = [what for given, what in ((a.weight, "weight"), (a.feet if feet else a.leg, "feet" if feet else "leg length")) if not given and not own]
    if supply:
        out["supply"] = dict(read=supply["read"], unsure=supply["unsure"], verdict=check and check["verdict"], why=check and rough(check["why"], check["most"]["walk"]))
    out["notes"] = notes + ["We cannot see your robot. Several causes can be true at once, and the test tells them apart."]
    if body and not own and s:
        out["link"] = ask_link(base.name, s, a.weight, a.leg and a.leg * body.every, power, a.feet, a.count != joints and a.count)
    return out


def cmd_diagnose(a):
    out = diagnose_ask(a)
    if a.json:
        print_json(out)
        return 0
    who = " ".join(str(x) for x in (out["count"] and f"{out['count']}x", out["servo"] or out["count"] and "servos of unknown name") if x)
    print(f"{', '.join(x for x in (out['robot'], who, out.get('supply', {}).get('read')) if x) or 'A walking robot'}. {out['label'][0].upper() + out['label'][1:] if out['symptom'] == 'one_leg' else 'It ' + out['label']}." + (
        f" You also named: {'; '.join(SYMPTOMS[k]['label'] for k in out['also'])}. Ask for that by itself." if out["also"] else ""))
    if out["before"]:
        print(f"\nBEFORE ANYTHING ELSE: {out['before']}")
    for x in out["dangers"]:
        print(f"\nDANGER: {x['cause']}\n   Why:  {x['why']}\n   Do:   {x['test']}\n   Fix:  {x['fix']}")
    if out["causes"]:
        print("\nLook here first:" if not out["dangers"] else "\nThen look here:")
    metered, fixes = None, {}
    for i, x in enumerate(out["causes"], 1):     # the same care with the meter and the same advice stand there once
        test, fix = x["test"].replace(METER, f"Multimeter at a servo plug, as in {metered}.") if metered else x["test"], f"As in {fixes[x['fix']]}." if x["fix"] in fixes else x["fix"]
        metered, _ = metered or (i if METER in x["test"] else None), fixes.setdefault(x["fix"], i)
        print(f"\n{i}. {x['cause']}\n   Why:  {x['why']}\n   Test: {test}\n   Fix:  {fix}")
    if out["others"]:
        print("\nLess likely, or nothing speaks for it yet:", *(f" - {t}" for t in out["others"]), sep="\n")
    q = out["question"]
    if q:
        print(f"\nThe one question to ask next: {q['ask']}\n   How: {q['how']}\n   The answer goes into {q['option']}. Nobody can tell: {q['skip']}.")
    print("", *([f"We read the supply as: {out['supply']['read']}. {' '.join(out['supply']['unsure'])}".strip()] if out.get("supply") else []), *out["notes"], sep="\n")
    if "link" in out:
        print(f"The same robot on the page, under \"Built it\": {out['link']}")
    return 0


def cmd_motors(a):
    base = load_robot(a.robot, a.terrain)
    weighed(base)
    below = None
    if a.servos:
        names = list(SERVOS) if a.servos.lower() == "all" else [servo(n.strip())["name"] for n in a.servos.split(",") if n.strip()]
        if any(n not in SERVOS for n in names):
            raise Problem("--servos takes names from the table, like \"SG90,MG90S\", or all")
        print(f"{base.name}: trying {len(names)} servo{'s' * (len(names) > 1)} in every joint", flush=True)
    else:
        print(f"{base.name}: {len(SERVOS)} servos in the table. Which of the ones that people use can hold it?", flush=True)
        names, below = short_list(base, threads=a.threads)
        if not names:
            raise Problem("no servo in the table can hold this robot without overheating. Shorter legs, less weight, or more legs")
        print(f"Trying {len(names)}: {', '.join(names)}." + (f" {below} cannot hold it." if below else "") + " Others: --servos \"NAME,NAME\" or --servos all.", flush=True)
    if not isinstance(base.source, dict):
        print(" - The weight stays as in the file for every servo: here a heavier or lighter one changes only strength and speed. Correct the masses before you buy.")
    imu = a.imu or (len(base.feet) < 4 and not a.no_imu)
    rows, start = [], read_gait(a.start, base) if a.start else None
    print(f"\n{'servo':<13}{'volts':>6}{'weight':>9}{'speed':>10}{'hottest':>9}{'worlds':>9}  verdict", flush=True)
    for name in sorted(names, key=lambda n: moves(SERVOS[n])):
        r = load_robot(a.robot, a.terrain, name)
        gait, res, _ = practise(r, a.walks, imu, a.seed, a.threads, start, True, log=lambda s: None)
        if res["verdict"] == "WALKS":                # money will be spent on this one: it has to pass a second exam with other worlds
            res, _ = evaluate(r, gait, a.threads, seed=54321, payload=False)
            p, kg = res["power"], res["weights"]
            if p and kg and p["ten_minutes"]["grams"] / 1000 > kg["trunk"]:         # can it carry the battery that this servo needs? `walk` will ask too
                res["spare_kg"], *_ = spare_weight(r, gait, res["speed"], a.threads)
                res.update(judge(r, res))
        hot = max(res["load"].values())
        rows.append(dict(servo=name, mass=r.mass, speed=res["speed"], hottest=hot, walked=res["disturbed"]["walked"], verdict=res["verdict"], problems=res["problems"]))
        print(f"{name:<13}{SERVOS[name]['volts']:>5g}V{r.mass:>7.2f}kg{res['speed']:>7.2f}m/s{hot:>8.0%}{res['disturbed']['walked']:>6}/100  "
              f"{res['verdict']}", flush=True)
    near = [x for x in rows if x["verdict"] == "WALKS, WITH PROBLEMS"]
    if near:                                          # a small change of the body may be enough for a servo that almost passes
        print("\nWhat is wrong with those that almost pass:")
        for x in near:
            print(f" - {x['servo']}: {' '.join(x['problems'])}".replace("Run `motors`, shorten", "Shorten"))
    ok = [x for x in rows if x["verdict"] == "WALKS"]
    if ok:
        x = SERVOS[ok[0]["servo"]]
        print(f"\nSmallest servo that does the job: {ok[0]['servo']} (the weakest of those that pass: {moves(x):g} N*m, {x['mass'] * 1000:.0f} g, {' x '.join(f'{v * 1000:.0f}' for v in x['size'])} mm)")
        bus = SERVOS[ok[0]["servo"]].get("bus")
        if bus:
            plain = next((x["servo"] for x in ok if "bus" not in SERVOS[x["servo"]]), None)
            print(f"It is a serial-bus servo ({bus.capitalize()}) and needs its own adapter board. "
                  + (f"Smallest ordinary PWM servo that does the job: {plain}" if plain else "No ordinary PWM servo on the list does the job."))
    else:
        print("\nNone of them passes. Lighten the body or shorten the legs, then try again.")
    Path(a.out or f"{base.name}-motors.json").write_text(json.dumps(rows, indent=1), encoding="utf-8")
    return 0 if ok else 1


def headline(res):
    """The verdict and what it stands on, in one line."""
    D, hot = res["disturbed"], max(res["load"].items(), key=lambda kv: kv[1])
    far, typical = res["distance_10s"], D["median_distance"]
    return (f"{res['verdict']}: " + ("falls even in the ideal world" if res["fell"] else f"{far:.2f} m in 10 s" + (f" (typically {typical:.2f} m with all faults)" if typical < .8 * far else ""))
            + f", {D['walked']} of {D['worlds']} changed worlds, hottest servo {hot[0]} at {hot[1]:.0%}")


def cmd_exam(a):
    """Anybody's robot and controller, examined by a test they did not write."""
    own = Path(a.robot).suffix == ".json" or not Path(a.robot).is_file()
    if not own and not a.servo and not a.servos and not a.keep_servo:
        raise Problem(f"which servo will drive it? --servo {{{', '.join(SERVOS)}}}, --servo \"20 kg cm, 11.1 rad/s, 68 g\" for another one, --servos FILE.json for one per joint, or --keep-servo to believe the torques in the file")
    if (a.servo or a.servos) and a.keep_servo:
        raise Problem("--servo and --keep-servo exclude each other")
    asked = servo_asked(a)
    if a.power:
        supply_asked(a.power)                        # before anything is computed
    if a.out:
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    if own:
        r = load_robot(a.robot, "flat", asked)
    else:
        try:
            r = Robot(a.robot, "flat", asked, foreign=True)
        except (ValueError, KeyError) as e:
            raise cannot_read(a.robot, e)
    call_it(r, a.robot)
    weighed(r)
    if len(r.feet) < 2:
        raise Problem("fewer than two feet reach the floor in the standing pose (key `home`, or all joints at 0)")
    if Path(a.controller).suffix == ".json":
        walker = read_gait(a.controller, r)
    else:
        walker = Outside(a.controller, r)
    res = {} if own else dict(replaced=replaced(r))
    if a.servo and not own:
        k, v = float(r.stall[0]), float(r.speed[0])
        res["own_file"] = (f"To put {asked if isinstance(asked, str) else asked['name']} into your own MuJoCo file: forcerange=\"-{k:.3g} {k:.3g}\" on each actuator (gear 1), and damping=\"{k / v:.3g}\" on "
                           f"each of its joints. The damping makes the torque fall to zero at {v:.3g} rad/s, as in a real motor.")
    out, states = evaluate(r, walker, a.threads, supply=a.power)
    fall = out.pop("_fall")
    res = dict(verdict=out.pop("verdict"), problems=out.pop("problems"), robot=r.name, servos=servo_list(r), exam_version=3, **res, **out)
    res["headline"], files, folder = headline(res), {}, a.out and Path(a.out).suffix != ".json"
    if folder:
        out_ = Path(a.out)
        out_.mkdir(parents=True, exist_ok=True)
        files = {k: str(v) for k, v in leave_page(out_, r, states, res, fall=fall, live=live(r, walker) if isinstance(walker, dict) else None).items() if v}
        files["numbers"] = str(out_ / "result.json")
        res["files"] = files
    if a.out:
        Path(files["numbers"] if folder else a.out).write_text(json.dumps(res, indent=1), encoding="utf-8")
    if a.json:
        print(json.dumps(res, indent=1))
        return 0 if res["verdict"] == "WALKS" else 1
    print(res["headline"])
    print("Battery: " + (res["supply"]["says"] if res["supply"] else "counted with full volts: name the battery with --power"))
    for x in own_strength(r):
        print("Servo: " + x)
    if res.get("not_tested"):
        print("Not tested: " + ", ".join(res["not_tested"]) + ("" if "stopping on command" not in res["not_tested"] else f" (act() has no `forward`{', it keeps its own clock' if walker.over or walker.lead else ''})"))
    for x in res["problems"]:
        print(" -", x)
    for what, k in (("Open this for the person", "page"), ("To send to a friend", "video"), ("All numbers", "numbers")):
        if files.get(k):
            print(f"{what}: {files[k]}")
    print(f"\n{r.name}: {r.nu} joints ({res['servos']}), {r.mass:.2f} kg, {len(r.feet)} feet, speed {res['speed']:.2f} m/s\n")
    for x, y in exam_rows(res):
        if x != "Battery":
            print(f"  {x:<20}{y}" + (f"; an estimate, {INERTIA}" if x == "Hottest servo" else ""))
    if "needs" in res:
        need = [t for k, t in (("motion_sensor", "a motion sensor"), ("joint_angles", "joint angles")) if res["needs"][k]]
        print(f"  {'Controller reads':<20}{' and '.join(need) or 'only the clock'}")
    if fall:
        print(f"  {'A typical failure':<20}{'falls after' if fall['fell'] else 'hardly gets on, for'} {fall['seconds']:.1f} s")
    if res["supply"] and res["supply"]["unsure"]:
        print(f"  {'Battery, assumed':<20}{' '.join(res['supply']['unsure'])}")
    if res.get("own_file"):
        print(f"\n{res['own_file']}")
    if res.get("replaced"):
        print("\nReplaced in your files, so that every robot meets the same physics:")
        for x in res["replaced"]:
            print(" -", x)
    return 0 if res["verdict"] == "WALKS" else 1


def replaced(r):
    """What the exam did not take from somebody else's file, in words."""
    m, out = r.facts["probe"], []
    i = [m.joint(n).id for n in r.names]
    drive = {m.actuator_trnid[a, 0]: a for a in range(m.nu) if m.actuator_trntype[a] == mujoco.mjtTrn.mjTRN_JOINT}

    def limit(j):
        """N*m that the file allows: at its motor, or at the joint, as a URDF does with `effort`."""
        if j in drive and m.actuator_forcelimited[drive[j]]:
            return float(np.abs(m.actuator_forcerange[drive[j]]).max() * abs(m.actuator_gear[drive[j], 0]))
        return float(np.abs(m.jnt_actfrcrange[j]).max()) if m.jnt_actfrclimited[j] else None
    had = [limit(j) for j in i]
    span = lambda v, u: f"{min(v):.3g} {u}" if max(v) - min(v) < .01 * max(v) else f"{min(v):.3g} to {max(v):.3g} {u}"
    if r.servo_name:
        damp = [m.dof_damping[m.jnt_dofadr[j]] for j in i]
        fast = [h / d for h, d in zip(had, damp) if h and d > 0]
        if Path(r.source).suffix.lower() == ".urdf":
            fast = [v for v in map(urdf_speeds(r.source).get, r.names) if v]
        out.append(f"servo: stall torque {span(r.stall, 'N*m')} (the file: {span(had, 'N*m') if None not in had else 'no limit on some or all joints'}), "
                   f"no-load speed {span(r.speed, 'rad/s')} (the file: {span(fast, 'rad/s') if len(fast) == len(i) else 'not limited everywhere'}); full torque at 8 degrees of error, gear friction 2% of stall")
        geared_ = {s["name"]: s["gear"] for s in r.servos.values() if s.get("gear")}
        out += [f"gear: {n} has {k:g} times the torque of the servo less {1 - e:.0%} loss, and 1/{k:g} of its speed" for n, (k, e) in geared_.items()]
        out += [x for x in r.notes if "borrowed" in x]
    else:
        out.append(f"kept: the file's torque limits, {span(r.stall, 'N*m')}, and top speeds, {span(r.speed, 'rad/s')} (20 where the file has none). Nobody checked that such a motor exists")
    out += ["floor, friction (0.5 to 1.2 instead of the file's), contact softness, time step (5 ms and 1 ms)",
            "sensors: tilt and rates get noise, commands come up to 40 ms late, position and speed over the floor are hidden from the controller",
            "kept: which of its own parts can touch each other, as the file says"]
    return out + r.facts["notes"]


def cmd_race(a):
    runs = []
    for p in a.runs:
        f = Path(p) / "states.npz"
        if not f.exists():
            raise Problem(f"{p}: no states.npz; first run `walk`, then give its output folder")
        z = np.load(f)
        src = json.loads(str(z["source"]))
        r = load_robot_source(src if isinstance(src, dict) else str(Path(p, src)), str(z["terrain"]), str(z["servo"]) or None)
        r.name = str(z["name"]) if "name" in z else r.name
        runs.append((r, z["states"].astype(float)))
    if len({r.terrain for r, _ in runs}) > 1:
        raise Problem("the robots walked on different terrain; a race needs the same one")
    half = [.55 * max(r.size, .2) for r, _ in runs]
    mid = [sum(half[:i]) * 2 + h for i, h in enumerate(half)]           # each robot gets a lane of its own width
    meshes, out = [], []
    for i, (r, st) in enumerate(runs):
        dt = r.model.opt.timestep
        r.model.opt.timestep = 4 * dt
        out.append(scene_robot(r, st, [], meshes, lane=mid[i] - sum(half)))
        r.model.opt.timestep = dt
    seen = {}
    for o in out:                         # same name twice: number them
        seen[o["name"]] = seen.get(o["name"], 0) + 1
        if seen[o["name"]] > 1:
            o["name"] += f" {seen[o['name']]}"
    path = Path(a.out or "race.html")
    write_viewer(path, out, a.title or "Race", "", max(r.size for r, _ in runs), meshes, ground_geoms(runs[0][0].model))
    for d, n in sorted(((st[-1, 1 + r.fq], o["name"]) for (r, st), o in zip(runs, out)), reverse=True):
        print(f"{n:<16}{d:.2f} m")
    print(f"See {path}")
    return 0


def load_robot_source(src, terrain, servo_name):
    if not isinstance(src, dict) and not Path(src).is_file():
        raise Problem(f"the robot file of this walk is gone: {src}. Put it back, or run `walk` again")
    servo_name = json.loads(servo_name) if servo_name and servo_name.startswith("{") else servo_name
    r = Robot(src, terrain, servo_name)
    if not isinstance(src, dict):
        call_it(r, src)
    return r


def main(argv=None):
    # some of the thousands of bad gaits make the physics explode; they score zero, nobody needs a warning about each
    mujoco.set_mju_user_warning(lambda message: None)
    def whole(least):
        def read(text):
            if not text.isdigit() or int(text) < least:
                raise argparse.ArgumentTypeError(f"{text!r}: a whole number, at least {least}")
            return int(text)
        return read
    p = argparse.ArgumentParser(prog="itwalks", description="Describe a robot, and it learns to walk.")
    p.add_argument("--version", action="version", version=__version__)
    sub = p.add_subparsers(dest="cmd", required=True)
    servo_file = lambda q: q.add_argument("--servos", metavar="FILE.json", help='one servo per joint, for a .xml or .urdf: {"FL_hip": "MG996R", "*_knee": {"name": "MG996R", "ratio": 2}}. ratio: turns of the servo for one turn of the joint')
    battery = lambda q: q.add_argument("--power", metavar="WHAT", help='what feeds the servos, like "4 AA NiMH" or "2S LiPo 2200 mAh, 6 V 10 A BEC": the walk pulls its volts down, and the servos get weaker with them')
    for name, fn, text in (("check", cmd_check, "draw the robot from four sides and look for mistakes"),
                           ("limits", cmd_limits, "how heavy it may be on a servo, for several leg lengths, and how many amps: seconds, no training"),
                           ("diagnose", cmd_diagnose, "a built robot sinks, shakes, resets, gets hot or falls: what to look at first, how to test it, and what to ask next"),
                           ("walk", cmd_walk, "learn to walk, test it, write video, 3D page, Arduino sketch and report: 35 seconds to 14 minutes, two legs take longest"),
                           ("servo", cmd_servo, "look a servo up in the table: strength, volts, amps and where each number comes from"),
                           ("motors", cmd_motors, "find the smallest servo this robot walks with"),
                           ("exam", cmd_exam, "test any robot with any controller: exam robot.xml controller.py --servo MG90S"),
                           ("race", cmd_race, "put several walks side by side in one 3D page")):
        q = sub.add_parser(name, help=text, description=text[:1].upper() + text[1:] + ".")
        q.set_defaults(fn=fn)
        if name == "servo":
            q.add_argument("text", help='a name or a part of it, a strength like "20kg", or your own test like "MG996R 600 g at 10 cm"')
            q.add_argument("--json", action="store_true", help="print all numbers and sources as JSON")
            q.add_argument("--model", action="store_true", help="the servo for a simulation of your own: torque, speed, inertia, play, delay, each with where it comes from")
            continue
        if name not in ("limits", "diagnose"):               # they write nothing
            q.add_argument("-o", "--out", help="a folder for the 3D page, the video and the numbers, or a FILE.json for the numbers alone" if name == "exam" else "a folder for the picture, or a FILE.png" if name == "check" else "the folder to write into" if name == "walk" else "where to write")
        if name == "race":
            q.add_argument("runs", nargs="+", help="output folders of `walk`")
            q.add_argument("--title")
            continue
        q.add_argument("robot", help="robot.json, MuJoCo .xml, .urdf, or a built-in name such as crab", **(dict(nargs="?") if name == "diagnose" else {}))
        if name == "exam":
            q.add_argument("controller", help="a .py with act(t), act(t, qpos, qvel) or act(t, qpos, qvel, forward=1, turn=0) -> {joint: angle} or a list, in radians, 50 times a second; or a controller.py or gait.json of this tool")
            q.add_argument("--servo", help='the servo in every joint: a name, the numbers of its data sheet like "20 kg cm, 11.1 rad/s, 68 g, 12 V", or your own test like "MG90S 450 g at 4 cm". Names: ' + ", ".join(SERVOS))
            servo_file(q)
            battery(q)
            q.add_argument("--keep-servo", action="store_true", help="believe the torques and speeds in the file")
            q.add_argument("--json", action="store_true", help="print everything as JSON instead of the table")
            q.add_argument("--threads", type=whole(1))
            continue
        if name in ("limits", "diagnose"):
            q.add_argument("--servo", help='a name from the table, a strength like "20kg", or your own test like "MG996R 600 g at 10 cm"' + ('; several to compare: "SG90, MG90S, MG996R"' if name == "limits" else ""))
            q.add_argument("--weight", type=float, metavar="KG", help="what the whole robot weighs, battery and servos included")
            q.add_argument("--leg", type=float, metavar="M", help="length of one leg in meters: upper plus lower leg")
            q.add_argument("--feet", type=float, metavar="M", help="for legs out to the side (hexapod, spider): how far a foot stands from the servo that lifts its leg, along the floor, in meters")
            if name == "limits":
                q.add_argument("--carry", type=float, metavar="KG", help="what it should carry, on top of the robot's own weight")
                q.add_argument("--count", type=int, metavar="N", help="how many of the servos this supply feeds, if there is one supply for each half of them")
            q.add_argument("--power", metavar="WHAT", help='what feeds the servos and what sits between: "4 AA", "2S LiPo 2200 mAh 25C, 5 A buck", "two 18650", "5 V 3 A adapter"')
            q.add_argument("--json", action="store_true", help="print everything as JSON")
            q.add_argument("--threads", type=whole(1))
            if name == "diagnose":
                q.add_argument("--symptom", required=True, metavar="WHAT", help=", ".join(SYMPTOMS) + '; or in the person\'s words: "collapses", "jitters", "brownout", "gets hot", "can\'t stand up"')
                q.add_argument("--count", type=int, metavar="N", help="how many servos the supply feeds, if not as many as the body has")
                for flag, what in (("rest", "at a servo plug, robot switched on, no load on the legs"), ("standing", "at the same plug while it stands or tries to"), ("battery", "at the battery at that same moment")):
                    q.add_argument(f"--volts-{flag}", type=float, metavar="V", help="measured " + what)
                for flag, what in (("lifted-ok", "held in the air, do all legs move as they should?"), ("touch-stops", "does the shaking stop when somebody holds the leg lightly?"),
                                   ("swap-follows", "two equal servos swapped: did the fault move along with the servo?"), ("alone-ok", "does the bad servo work well when it is the only one plugged in?"),
                                   ("brain-ok", "with its own power, does the controller keep running while the servos move?"), ("at-once", "did it smoke or get hot the moment the battery was plugged in?")):
                    q.add_argument(f"--{flag}", type=yes_no, metavar="yes|no", help=what)
                q.add_argument("--tried", action="append", metavar="CAUSE", help="what they changed already without success: --tried regulator. Causes: " + ", ".join(CAUSES))
                q.add_argument("--skip", action="append", metavar="QUESTION", help="a question that nobody can answer, by its option: --skip volts-standing. It is not asked again")
            continue
        q.add_argument("--terrain", default="flat", help="flat, slope:DEG, stairs:HEIGHT_M, rough:HEIGHT_M")
        q.add_argument("--threads", type=whole(1))
        if name != "motors":
            q.add_argument("--servo", help='use this servo in every joint: a name, or numbers like "20 kg cm, 11.1 rad/s, 68 g, 12 V". Names: ' + ", ".join(SERVOS))
            servo_file(q)
            q.add_argument("--servo-test", metavar="WHAT", help='what your own servo lifted, like "300 g at 4 cm": replaces the torque in our table')
        if name == "motors":
            q.add_argument("--servos", metavar="NAMES", help="which servos to try, like \"SG90,MG90S,MG996R\", or all. Without it: at most eight that people really use and that can hold this robot")
        if name != "check":
            q.add_argument("--walks", type=whole(1), help="how many walks to try (default 10000, or 24000 for fewer than four feet)")
            q.add_argument("--seed", type=whole(0), default=0)
            q.add_argument("--start", help="begin from this gait.json")
            g = q.add_mutually_exclusive_group()
            g.add_argument("--imu", action="store_true", help="let the gait use a motion sensor (default for 2 feet)")
            g.add_argument("--no-imu", action="store_true", help="never use one")
        if name in ("walk", "check"):
            battery(q)
        if name == "walk":
            q.add_argument("--board", choices=("pins", "pca9685"), help="what the servos plug into: the pins of an Uno, Nano, Mega, ESP32 or Pico, or a PCA9685 servo board (default: pins for up to 8 servos)")
            q.add_argument("--phone", action="store_true", help="steer from a phone: the program is for an ESP32, which opens its own WiFi with one page of buttons. Not yet tried on a real ESP32")
            q.add_argument("--button", metavar="PIN", help="a push button between this pin and ground: a press, and it walks for 10 seconds; a press while it walks, and it stops")
            q.add_argument("--no-video", action="store_true")
            q.add_argument("--no-steer", action="store_true", help="do not learn to turn, go back and step sideways")
            q.add_argument("--once", action="store_true", help="do not practise longer when it fails")
            q.add_argument("--max-load", type=float, default=HOT, metavar="SHARE",
                           help=f"average torque a servo may use, as a share of stall torque (default {HOT}; 1 = go all out, servos will overheat)")
    a = p.parse_args(argv)
    junk = Path("MUJOCO_LOG.TXT")             # MuJoCo drops this where you stand when a trial gait blows up
    keep = junk.exists()
    try:
        return a.fn(a)
    except Problem as e:
        print(f"itwalks: {e}", file=sys.stderr)
        return 2
    finally:
        if not keep and junk.exists():
            junk.unlink()


if __name__ == "__main__":
    sys.exit(main())
