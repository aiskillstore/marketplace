/* 四层结尾到分词：输入框与上下文沿同一时间轴跨页。 */
(() => {
  const { T, TW, c, ez, lerp, seg } = K;
  const CENTER = 640;
  const W = 952;
  const H = 82;
  const LEFT = (1080 - W) / 2;
  const COMPOSER_H = 182;
  const ROW_H = 144;
  const INPUT_GAP = 70;
  const ROW_GAP = 52;
  const PROMPT = '帮我把这段代码改成 Python';
  const PROMPT_CHARS = Array.from(PROMPT);
  const CONTEXT = [
    { label: '系统', text: '你是一个编程助手', start: -.64, end: .24 },
    { label: '历史', text: '上一轮你写了一段 JS 代码', start: .48, end: 1.39 },
    { label: '你', text: PROMPT, start: 1.52, end: 2.42 }
  ];
  const TOKENS = ['帮我', '把', '这段', '代码', '改成', 'Python'];
  const IDS = ['7429', '2603', '25872', '2685', '13522', '919'];
  const TOKEN_WIDTHS = [136, 110, 144, 148, 144, 180];
  const TOKEN_TOTAL_WIDTH = TOKEN_WIDTHS.reduce((sum, value) => sum + value, 0);
  const REQUEST_INK = '#111110';
  const ease = (time, start, end) => ez.io2(seg(time, start, end));

  function composer(g, y, t) {
    const typed = Math.floor(PROMPT_CHARS.length * seg(t, -3.32, -1.82));
    const text = PROMPT_CHARS.slice(0, typed).join('');
    const send = ease(t, -1.75, -1.37);
    const pressed = 1 - .13 * Math.sin(Math.PI * seg(t, -1.17, -.89));
    const inputX = LEFT + 36;
    K.rr(g, LEFT, y - COMPOSER_H / 2, W, COMPOSER_H, 29);
    g.fillStyle = '#191b19';
    g.fill();
    g.strokeStyle = '#8c8c83';
    g.lineWidth = 2.2;
    g.stroke();
    T(g, text, inputX, y - 34, 'cap', { col: '#f4f1e8', bl: 'middle' });
    if (t < -1.49) {
      const caret = inputX + TW(g, text, 'cap') + 3;
      K.ln(g, caret, y - 54, caret, y - 17, '#f0e2c2', 2);
    }

    const controlY = y + 44;
    const addX = inputX + 4;
    K.circ(g, addX, controlY, 24);
    g.strokeStyle = '#797a72';
    g.lineWidth = 1.8;
    g.stroke();
    K.ln(g, addX - 9, controlY, addX + 9, controlY, '#deddd5', 2.2);
    K.ln(g, addX, controlY - 9, addX, controlY + 9, '#deddd5', 2.2);

    const sendX = LEFT + W - 44;
    K.circ(g, sendX, controlY, 25 * pressed);
    g.fillStyle = send > .99 ? '#f1eddf' : '#3f413b';
    g.fill();
    g.save();
    g.globalAlpha *= send;
    if (send <= .99) { g.fillStyle = '#f1eddf'; g.fill(); }
    g.restore();
    g.beginPath();
    g.moveTo(sendX, controlY + 9);
    g.lineTo(sendX, controlY - 10);
    g.moveTo(sendX - 8, controlY - 2);
    g.lineTo(sendX, controlY - 10);
    g.lineTo(sendX + 8, controlY - 2);
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 2.6;
    g.strokeStyle = send > .5 ? '#1b1b16' : '#c2c4ba';
    g.stroke();
  }

  function contextRow(g, row, y, height, radius, alpha, focus) {
    g.save();
    g.globalAlpha *= alpha * ease(height, 6, 48);
    K.rr(g, LEFT, y - height / 2, W, height, radius);
    g.fillStyle = row.label === '你' ? '#efeeea' : '#d0d0c9';
    g.fill();
    if (focus > 0) {
      g.strokeStyle = c('gold', focus);
      g.lineWidth = 3;
      g.stroke();
    }
    const textAlpha = ease(height, 32, 78);
    T(g, row.label, LEFT + 28, y, 'sub', { col: '#50504e', bl: 'middle', alpha: textAlpha });
    T(g, row.text, LEFT + 144, y, 'cap', { col: REQUEST_INK, bl: 'middle', alpha: textAlpha });
    g.restore();
  }

  K.drawPromptSequence = function (g, t) {
    const gather = ease(t, 4.10, 5.10);
    const contextPresence = 1 - gather;
    const contextAlpha = 1 - ease(gather, 0, .59);
    const inputHeight = COMPOSER_H * contextPresence;
    const rows = CONTEXT.map((row, i) => {
      const progress = ease(t, row.start, row.end);
      const height = progress * (i === 2 ? lerp(ROW_H, H, gather) : ROW_H * contextPresence);
      const gap = (i === 0 ? INPUT_GAP : ROW_GAP) * progress * contextPresence;
      return { ...row, height, gap };
    });
    const totalHeight = inputHeight + rows.reduce((sum, row) => sum + row.height + row.gap, 0);
    let top = CENTER - totalHeight / 2;
    if (inputHeight > 0) {
      g.save();
      g.beginPath(); g.rect(0, top, 1080, inputHeight); g.clip();
      g.globalAlpha *= contextAlpha;
      composer(g, top + inputHeight / 2, t);
      g.restore();
      top += inputHeight;
    }
    rows.forEach((row, i) => {
      if (row.height <= 0) return;
      top += row.gap;
      const focus = i === 2 ? ease(t, 2.54, 2.88) * (1 - ease(t, 3.12, 3.36)) :
        i === 1 ? ease(t, 3.19, 3.45) * (1 - ease(t, 3.82, 4.12)) : 0;
      contextRow(g, row, top + row.height / 2, row.height, Math.min(22 * contextPresence, row.height / 2), i === 2 ? 1 : contextAlpha, focus);
      top += row.height;
    });
  };

  function tokenRow(g, t, y, numberY) {
    const joined = ease(t, 5.1, 5.49);
    const cut = ease(t, 5.49, 6.14);
    const gap = 18 * cut;
    const widths = TOKEN_WIDTHS.map(w => lerp(w * W / TOKEN_TOTAL_WIDTH, w, joined));
    const width = widths.reduce((sum, value) => sum + value, 0) + gap * (TOKENS.length - 1);
    let x = (1080 - width) / 2;
    let originalX = LEFT + 144;
    g.fillStyle = '#efeeea';
    if (!gap) g.fillRect(x, y - H / 2, width, H);
    const tokens = TOKENS.map((token, index) => {
      const w = widths[index], cx = x + w / 2;
      if (gap) g.fillRect(x, y - H / 2, w, H);
      x += w + gap;
      const originalWidth = TW(g, token, 'cap');
      if (index === TOKENS.length - 1) originalX += TW(g, ' ', 'cap');
      const textX = lerp(originalX + originalWidth / 2, cx, joined);
      originalX += originalWidth;
      // 色块先绘制，随后统一绘制字形；连排请求里的字形可以跨过尚未打开的切口。
      return { cx, textX, edge: x - gap };
    });
    T(g, '你', LEFT + 28, y, 'sub', { col: '#50504e', bl: 'middle', alpha: 1 - joined });
    TOKENS.forEach((token, index) => {
      const { cx, textX, edge } = tokens[index];
      T(g, token, textX, y, 'cap', { al: 'center', col: REQUEST_INK, bl: 'middle' });
      if (index !== TOKENS.length - 1) {
        const seam = seg(t, 5.43 + index * .035, 5.51 + index * .035) * (1 - cut);
        K.ln(g, edge + gap / 2, y - H / 2 - 9, edge + gap / 2, y + H / 2 + 9, c('gold', seam), 2);
      }
      const idIn = ease(t, 6.57 + index * .105, 6.92 + index * .105);
      if (idIn > 0) {
        const target = Math.max(y + 96, numberY);
        K.ln(g, cx, y + H / 2 + 16, cx, target - 24, c('gold', .65 * idIn), 1.5);
        T(g, IDS[index], cx, target, 'num', { al: 'center', col: c('gold', idIn), bl: 'middle' });
        const bead = seg(t, 7.4 + index * .115, 8.2 + index * .115);
        K.spark(g, cx, lerp(y + H / 2 + 16, target - 24, bead), 2.8, 'gold', Math.sin(Math.PI * bead));
      }
    });
  }

  function organize(g, t) {
    const numbers = ease(t, 6.53, 7.26);
    if (t < 5.1) K.drawPromptSequence(g, t);
    else tokenRow(g, t, CENTER - 169 * numbers, CENTER + 191 * numbers);
  }

  K.useTokenization = function () {
    let clock;
    const referenceDuration = 8.964416;
    function voiceClock(t) {
      if (!clock) {
        const cfg = window.__cfg;
        const referenceCues = [['整理', 2.757749], ['切分', 5.482208], ['编号', 6.852833]];
        clock = [[0, 0], ...referenceCues.map(([word, target]) => [
          cfg.cues.find(([, text]) => text.includes(word))?.[0] ?? target * cfg.dur / referenceDuration,
          target
        ]).sort((a, b) => a[0] - b[0]), [cfg.dur, referenceDuration]];
      }
      const i = clock.findIndex(([at], index) => index > 0 && t <= at);
      if (i < 1) return referenceDuration;
      return lerp(clock[i - 1][1], clock[i][1], seg(t, clock[i - 1][0], clock[i][0]));
    }
    for (const id of ['p03p', 'p03a']) {
      K.SC[id].draw = (g, visualTime, state, pixelScale, pageTime) => organize(g, voiceClock(pageTime));
    }
  };
})();
