"""Reynolds & Gutman, Analysis, Tabellen 1 bis 5. Nur bereits kodierte Leitern.

Die sprachliche Reflexion läuft im Skill. Dieses Skript übernimmt erst nach
der inhaltlichen Kodierung. Jede Zeile enthält eine einzelne erhobene Leiter.
Mögliche Antworten aus einer Modellreflexion sind keine Interviewdaten.
A steht für Merkmal, C für Folge und V für persönlichen Wert.

Aufruf mit JSON aus einer Datei oder über den Standardeingang (-).
{"codes":{"x":"A","y":"C","z":"V"},
 "leitern":[{"person":"P1","folge":["x","y","z"]}]}
Optionales Feld karte mit manuell platzierten Kanten, z.B. [["x","y"],["y","z"]].
Alle Zählpaare sind [direkt, indirekt]. Die Datenherkunft muss der Anwender prüfen.
"""
import argparse
from types import GeneratorType
from collections import Counter
import json
from itertools import combinations
from pathlib import Path
import sys


def valid_id(value):
    return isinstance(value, str) and value.strip() == value and bool(value)


def validate(data):
    """Prüft Codes und Reihenfolge. Unvollständige Leitern bleiben erhalten."""
    if not isinstance(data, dict) or set(data) - {'codes', 'leitern', 'karte'}:
        raise ValueError('Erwartet codes, leitern und optional karte.')
    codes = data.get('codes')
    if not isinstance(codes, dict) or not codes or any(
            not valid_id(key) or value not in ('A', 'C', 'V') for key, value in codes.items()):
        raise ValueError('Jeder Code braucht eine eindeutige ID und Ebene A, C oder V.')
    rows = data.get('leitern')
    if not isinstance(rows, list) or not rows:
        raise ValueError('Leitern fehlen.')
    for n, row in enumerate(rows, 1):
        if not isinstance(row, dict) or set(row) != {'person', 'folge'} or not valid_id(row['person']):
            raise ValueError(f'Zeile {n} braucht person und folge.')
        seq = row['folge']
        if not isinstance(seq, list) or not seq or any(not valid_id(k) or k not in codes for k in seq):
            raise ValueError(f'Leiter {n} leer oder Code unbekannt.')
        if len(set(seq)) != len(seq) or any(codes[a] > codes[b] for a, b in zip(seq, seq[1:])):
            raise ValueError(f'Leiter {n} hat Wiederholung oder Ebenenrücksprung. Kodierung prüfen.')
    return codes, rows


def count(rows, mode):
    """Zählt je Leiter alle geordneten Paare. Nur Nachbarn sind direkt verbunden."""
    frequencies = Counter()
    seen = {}
    per_type = set()
    for row in rows:
        for i, a in enumerate(row['folge']):
            for j, b in enumerate(row['folge'][i+1:], i+1):
                indirect = int(j-i > 1)
                if mode == 'person':
                    key = (row['person'], a, b)
                    # Konvention bei Überlappung: ein Paar pro Person, direkt vor indirekt.
                    seen[key] = min(indirect, seen.get(key, 1))
                elif mode == 'person-typ':
                    per_type.add((row['person'], a, b, indirect))
                else:
                    frequencies[a, b, indirect] += 1
    for _, a, b, kind in per_type:
        frequencies[a, b, kind] += 1
    for (_, a, b), kind in seen.items():
        frequencies[a, b, kind] += 1
    return frequencies


def totals(pairs):
    """Summiert direkte und vermittelte Beziehungen getrennt."""
    direct = indirect = 0
    for d, i in pairs:
        direct += d
        indirect += i
    return [direct, indirect]


def graph(codes, matrix, edges, threshold, exact, total):
    """Erreichbarkeit und vollständige A–V-Pfade ohne künstliche Schleifen."""
    result = dict(schwelle=threshold, kanten=sorted(edges))
    outgoing = {key: [] for key in codes}
    for a, b in sorted(edges):
        outgoing[a].append(b)
    reach = {}
    todo = set(codes)
    while todo:
        ready = {a for a in todo if all(b in reach for b in outgoing[a])}
        if not ready:
            result['fehler'] = 'Zyklus. Gleichstufige Beziehungen anhand der Einzelleitern prüfen.'
            return result
        for a in ready:
            reach[a] = set(outgoing[a])
            for b in outgoing[a]:
                reach[a].update(reach[b])
        todo -= ready
    # Ein erreichbares Paar trägt nur einmal zur Abdeckung bei, auch bei mehreren Wegen.
    covered = totals(matrix[a][b] for a in codes for b in reach[a])
    result.update(erfasst=covered, abdeckung=sum(covered)/total if total else None)
    # Schwelle als explizite Operationalisierung von „hoch“. Auch gemischte
    # Verknüpfungen können bei genügend Gesamtbelegen eine Kante tragen.
    types = {key: {} for key in codes}
    for a in codes:
        for b, (direct, indirect) in matrix[a].items():
            if b not in reach[a]:
                continue
            adjacent = (a, b) in edges
            if direct >= threshold:
                kind = 'A-D' if adjacent else 'N-D'
            elif direct + indirect >= threshold > indirect:
                kind = 'gemischt'
            elif indirect >= threshold:
                kind = 'A-I' if adjacent else 'N-I'
            else:
                kind = 'unter Schwelle' if adjacent else 'N-O'
            types[a][b] = kind
    result['typen'] = types
    result['pfade'] = paths(codes, matrix, outgoing, exact)
    return result


def paths(codes, matrix, outgoing, exact):
    """Liefert jeden A–V-Weg der Karte. exakte_leitern zählt nur identische Eingabezeilen."""
    # Karten können Teilfolgen verschiedener Personen verbinden. Der Generator
    # spart Speicher, die Anzahl möglicher Wege kann trotzdem exponentiell wachsen.
    stack = [[a] for a in reversed(list(codes)) if codes[a] == 'A']
    while stack:
        path = stack.pop()
        last = path[-1]
        if codes[last] == 'V':
            pairs = [matrix[a][b] for a, b in combinations(path, 2)]
            yield dict(folge=path, summen=totals(pairs), exakte_leitern=exact[tuple(path)],
                              belegte_paare=sum(bool(d or i) for d, i in pairs),
                              moegliche_paare=len(pairs))
        for b in reversed(outgoing[last]):
            stack.append(path + [b])



def analyse(data, mode, thresholds, basis):
    """Bildet aus denselben Zähldaten je Schwelle eine Karte zum Vergleich."""
    codes, rows = validate(data)
    f = count(rows, mode)
    matrix = {a: {b: [f[a, b, 0], f[a, b, 1]] for b in codes} for a in codes}
    outgoing = {a: totals(matrix[a].values()) for a in codes}
    incoming = {b: totals(matrix[a][b] for a in codes) for b in codes}
    sums = totals(outgoing.values())
    exact = Counter(tuple(row['folge']) for row in rows)
    result = dict(modus=mode, basis=basis, matrix=matrix, summen=sums,
                  ausgang=outgoing, eingang=incoming, karten=[], codes=codes,
                  personen=len({row['person'] for row in rows}), leitern=len(rows),
                  ohne_wert=sum(codes[p[-1]] != 'V' for p in (r['folge'] for r in rows)),
                  hinweis='[direkt, indirekt]. Bei person zählt jedes Paar einmal, direkt vor indirekt. '
                          'Bei person-typ wird pro Person und Paar jeder Beziehungstyp einmal gezählt. '
                          'Exakte Leitern zählen stets Datenzeilen. Kartenpfade können synthetisch sein.')
    for t in thresholds:
        edges = {(a, b) for a in codes for b, pair in matrix[a].items()
                 if (pair[0] if basis == 'direkt' else sum(pair)) >= t}
        result['karten'].append(graph(codes, matrix, edges, t, exact, sum(sums)))
    if 'karte' in data:
        if not isinstance(data['karte'], list):
            raise ValueError('karte muss eine Liste von Paaren sein.')
        manual = set()
        for edge in data['karte']:
            if (not isinstance(edge, list) or len(edge) != 2 or
                    any(not valid_id(k) or k not in codes for k in edge) or
                    not any(matrix[edge[0]][edge[1]]) or tuple(edge) in manual):
                raise ValueError('Manuelle Kante fehlt in den Daten, ist ungültig oder doppelt.')
            manual.add(tuple(edge))
        result['manuell'] = [graph(codes, matrix, manual, t, exact, sum(sums)) for t in thresholds]
    return result


def unique_keys(items):
    """Verhindert, dass der JSON-Import doppelte Codes unbemerkt überschreibt."""
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError(f'Doppelter Schlüssel {key}')
        result[key] = value
    return result


def write_json(value, stream):
    """Stromausgabe auch bei vielen kombinierbaren Kartenpfaden."""
    if isinstance(value, dict):
        stream.write('{')
        for index, (key, item) in enumerate(value.items()):
            if index:
                stream.write(',')
            stream.write(json.dumps(key, ensure_ascii=False) + ':')
            write_json(item, stream)
        stream.write('}')
    elif isinstance(value, (list, GeneratorType)):
        stream.write('[')
        for index, item in enumerate(value):
            if index:
                stream.write(',')
            if isinstance(value, GeneratorType):
                stream.write(json.dumps(item, ensure_ascii=False))
            else:
                write_json(item, stream)
        stream.write(']')
    else:
        stream.write(json.dumps(value, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('datei')
    parser.add_argument('--modus', choices=['nennung', 'person', 'person-typ'], default='nennung')
    parser.add_argument('--basis', choices=['gesamt', 'direkt'], default='gesamt')
    parser.add_argument('--schwellen', type=int, nargs='+', required=True)
    args = parser.parse_args()
    if min(args.schwellen) < 1:
        parser.error('Schwellen müssen positiv sein.')
    try:
        raw = sys.stdin.read() if args.datei == '-' else Path(args.datei).read_text(encoding='utf-8')
        output = analyse(json.loads(raw, object_pairs_hook=unique_keys),
                         args.modus, args.schwellen, args.basis)
        write_json(output, sys.stdout)
        print()
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
