#!/usr/bin/env node
/**
 * Readable transcript from the events file of a bridge (--output). Optional: run it when you need it,
 * after the call or while it is still on.
 *
 *   node transcript.js meeting-events.jsonl                          (on the screen)
 *   node transcript.js meeting-events.jsonl --output meeting.txt     (into a new file)
 *
 * Options: --format text|markdown, --bot-name Juno.
 *
 * The events file is only read, never changed, and an existing file is never overwritten.
 * Same output as scripts/python/transcript.py.
 */

import { readFileSync, realpathSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';

const NO_BOT_WORDS = 'The bot also spoke, but its words are not in this file (written before version 1.1.31 '
  + 'of the skill).';
const SPEECH_FAILED = "The bot's voice failed at least once: some of its sentences may not have been heard.";
const EMPTY = '(nothing was said in this file)';
const TIME = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)/;

// One line of text, whatever is inside.
function clean(value) {
  if (typeof value !== 'string') return '';
  return Buffer.from(value, 'utf8').toString('utf8').replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
}

function speakerOf(event) {
  let who = event.speaker;
  if (who && typeof who === 'object') who = who.name || who.id;
  return clean(who) || 'Unknown';
}

// tts.interrupted (visual bridges) lists the sentences people heard (played) and did not hear in
// full (not_played): the first of those was cut, everything after it was never spoken.
function markInterrupted(said, event) {
  const [played, missed] = [event.played, event.not_played].map(list => (list || []).map(clean));
  for (const [wanted, firstMissed] of [[[...played, ...missed], played.length], [missed, 0]]) {
    for (let i = wanted.length ? said.length - wanted.length : -1; i >= 0; i--) {
      if (!wanted.every((text, n) => said[i + n].text === text)) continue;
      said.slice(i + firstMissed).forEach((line, n) => {
        line.mark = n === 0 && missed.length ? ' (cut off)' : ' (not spoken)';
      });
      return;
    }
  }
}

// The conversation of each call in the file (a file can hold several calls).
function callsOf(events, botName) {
  const calls = [];
  let call = null;
  for (const event of events) {
    const name = event.event || event.type;
    if (!call || name === 'call.created') {
      call = { id: name === 'call.created' ? clean(event.call_id) : '', lines: [], said: [], chats: [],
        bot: botName || clean(event.bot_name) || 'Bot', spoke: false, words: false, failed: false };
      calls.push(call);
    }
    const add = (who, text, chat = false) => {
      const line = { who, text: clean(text), chat, mark: '', time: event.timestamp };
      if (line.text) call.lines.push(line);
      return line;
    };

    if (name === 'user.message' || name === 'transcript.final') {
      add(speakerOf(event), event.text);
    } else if (name === 'voice.text') {
      call.words = true;
      add(call.bot, event.text);
    } else if (name === 'bot.said') {
      call.words = true;
      call.said.push(add(call.bot, event.text));
    } else if (name === 'chat.received' || name === 'chat.message') {
      add(clean(event.sender) || 'Unknown', event.message, true);
    } else if (name === 'bot.chat') {
      call.chats.push(add(call.bot, event.message, true));
    } else if (name === 'chat.failed') {
      const line = call.chats.find(l => l.text === clean(event.message) && !l.mark);
      if (line) line.mark = event.reason === 'not_confirmed' ? ', maybe not posted' : ', not posted';
    } else if (name === 'tts.interrupted') {
      markInterrupted(call.said, event);
      call.said = [];
    } else if (name === 'tts.done') {
      call.spoke = true;
    } else if (name === 'tts.error' && event.reason !== 'not_in_realtime') {
      call.failed = true;
    }
  }
  return calls;
}

function render(events, markdown, botName) {
  const out = markdown ? ['# Meeting transcript', ''] : [];
  const calls = callsOf(events, botName).filter(c => c.lines.length);
  for (const call of calls) {
    const times = call.lines.map(l => (typeof l.time === 'string' ? l.time.match(TIME) : null));
    const day = (times.find(Boolean) || [])[1];
    const title = `Call${call.id ? ` ${call.id}` : ''}${day ? `, ${day}, times in UTC` : ''}`;
    out.push(...(markdown ? [`## ${title}`, ''] : [title]));
    const notes = call.spoke && !call.words ? [NO_BOT_WORDS] : [];
    if (call.failed) notes.push(SPEECH_FAILED);
    for (const note of notes) out.push(...(markdown ? [`_${note}_`, ''] : [`Note: ${note}`]));
    call.lines.forEach((line, i) => {
      const clock = times[i] ? times[i][2] : '';
      const chat = line.chat ? ` (chat${line.mark})` : '';
      const after = line.chat ? '' : line.mark;
      out.push(markdown
        ? `- **${line.who}**${chat}${clock ? ` ${clock}` : ''}: ${line.text}${after}`
        : `${clock ? `${clock} ` : ''}${line.who}${chat}: ${line.text}${after}`);
    });
    out.push('');
  }
  if (!calls.length) out.push(EMPTY, '');
  return `${out.slice(0, -1).join('\n')}\n`;
}

function stop(message, code = 1) {
  console.error(`transcript.js: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const usage = 'usage: node transcript.js <events file> [--format text|markdown] [--output <new file>] [--bot-name <name>]';
  const opts = { events: '', format: 'text', output: '', 'bot-name': '' };
  for (let i = 0; i < argv.length; i++) {
    const [, key, value] = argv[i].match(/^--([a-z-]+)(?:=(.*))?$/s) || [];
    if (key === 'help') { console.log(usage); process.exit(0); }
    if (key && key !== 'events' && key in opts) {
      opts[key] = value ?? argv[++i];
      if (opts[key] === undefined) stop(`--${key} needs a value\n${usage}`, 2);
    } else if (!argv[i].startsWith('--') && !opts.events) {
      opts.events = argv[i];
    } else {
      stop(`don't know ${argv[i]}\n${usage}`, 2);
    }
  }
  if (!opts.events || !['text', 'markdown'].includes(opts.format)) stop(usage, 2);
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  let raw;
  try {
    raw = readFileSync(opts.events, 'utf8').replace(/^\uFEFF/, '');
  } catch (e) {
    stop(`can't read ${opts.events}: ${e.message}`);
  }
  const events = [];
  let broken = 0;
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const event = JSON.parse(line);
      if (event && typeof event === 'object' && !Array.isArray(event)) events.push(event);
    } catch { broken++; }
  }
  if (broken) console.error(`transcript.js: ${broken} unreadable line(s) skipped`);

  const text = render(events, opts.format === 'markdown', clean(opts['bot-name']));
  if (!opts.output) {
    process.stdout.write(text);
    return;
  }
  try {
    writeFileSync(opts.output, text, { encoding: 'utf8', flag: 'wx' }); // wx: only a new file
  } catch (e) {
    stop(e.code === 'EEXIST' ? `${opts.output} already exists and is never overwritten. Choose a new file name.`
      : `can't write ${opts.output}: ${e.message}`);
  }
}

// realpathSync: also when the skill folder is a link (many agents install it that way).
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
