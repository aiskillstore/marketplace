# Folder & ZIP Delivery Acceptance

[中文](README.md)

Use this skill to verify outsourced deliverables, documents, software, or asset packages against explicit requirements and reproducible file evidence. It never invents missing requirements or treats the candidate itself as an independent baseline.

## How to use

Supply the complete delivery-acceptance folder to an agent that supports SKILL.md, following that application's official loading instructions. There is no automatic installer or configuration change. The standalone local verifier uses Python 3.9+ and the standard library only, without a network, API key, or third-party dependency.

Try the bundled fictional example from the folder:

    python scripts/audit_delivery.py examples/example_delivery --manifest examples/expected.json

Use python3 if appropriate. The checker writes JSON to stdout and does not change the inputs. The sample provides a known baseline for fictional files; real expected hashes must come from an independent trustworthy source. See the [manifest and evidence reference](references/manifest.md).

Example request to an agent: "Use delivery-acceptance to verify my explicitly selected folder or ZIP against our agreed criteria. Return a private report, without modifying or publishing the source. Mark insufficient evidence as NEEDS_REVIEW."

## Scope

- Exact relative names, bytes, SHA-256, duplicate content, and optional limited magic-header or text checks.
- Bounded streaming of ZIP members and CRC checks, rejecting unsafe paths, links, and name conflicts. No extraction, execution, or recursion into nested archives.
- PASS means the requested mechanical checks have sufficient evidence; FAIL means a confirmed mismatch; NEEDS_REVIEW means incomplete or insufficient evidence. Functional quality, media rendering, malware, access rights and licensing require separate appropriate checks.

The bundled data are fictional. The code was AI-assisted and tested with synthetic fixtures; tests do not certify every platform or adversarial input. Only inspect authorized stable files. Reports may contain file names and hashes; review them before sharing.

## License

This repository is released under the [MIT License](LICENSE). Use, copying, modification, redistribution, and commercial reuse are permitted subject to retaining the copyright and permission notice in copies or substantial portions of the software. The software is provided as is, without warranty.

The license applies only to the Skill, verification code, documentation and fictional examples released in this repository. It does not extend to other products, music, user files, or material not published here.
