(() => {
  if (window.__roAutoBotLoaded) return;
  window.__roAutoBotLoaded = true;

  const STORAGE_KEY = 'ro_survivors_autobot_cfg_v1';
  const defaultCfg = {
    autoClick: false,
    autoCard: false,
    autoMove: false,
    autoEnter: false,
    customKeywords: '',
    minimized: false,
    posX: null,
    posY: null
  };

  let cfg = { ...defaultCfg };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    cfg = { ...defaultCfg, ...saved };
  } catch (_) {}

  const saveCfg = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  };

  // 優先順序：結算與進場（前往野外 > 出發 > 返回角色）> 取得 > 冷卻 > 詠唱 > 尋寶 > 其他
  const BASE_CLICK_KEYWORDS = [
    '前往野外', '出發', '返回角色', '取得',
    '冷卻藥水', '冷卻祝福', '冷卻',
    '雙重詠唱', '詠唱',
    '驚奇秘藥', '尋寶藥水', '尋寶',
    '範圍秘藥', '範圍', '撿取', '拾取',
    '智慧神器', '貪婪神器', '力量神器',
    '開始遠征', '進入關卡', '開始挑戰',
    '再來一局', '重新開始', '再次挑戰', '重新挑戰', '下一局',
    '開啟寶箱', '開寶箱', '打開寶箱', '開啟', '領取', '全部領取',
    '繼續', '確定', '確認',
    'Play Again', 'Try Again', 'Retry', 'Restart', 'Open', 'Claim', 'Continue'
  ];

  let lastClickTime = 0;
  let walkingRight = false;

  // --- Floating UI Panel (Compact + Draggable) ---
  const panel = document.createElement('div');
  panel.id = 'ro-autobot-panel';
  panel.style.cssText = [
    'position:fixed',
    'z-index:2147483647',
    'background:rgba(18,20,28,0.9)',
    'color:#f1f5f9',
    'border:1px solid rgba(148,163,184,0.35)',
    'border-radius:10px',
    'font-family:system-ui,-apple-system,"Segoe UI",sans-serif',
    'font-size:12px',
    'line-height:1.35',
    'box-shadow:0 6px 18px rgba(0,0,0,0.45)',
    'backdrop-filter:blur(6px)',
    'user-select:none',
    '-webkit-user-select:none'
  ].join(';');

  panel.innerHTML = `
    <div id="ro-bot-header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:move;touch-action:none;">
      <strong id="ro-bot-title" style="font-size:12px;color:#38bdf8;white-space:nowrap;">掛機 v10</strong>
      <button id="ro-bot-min" type="button" style="background:#334155;color:#e2e8f0;border:none;border-radius:5px;padding:2px 7px;cursor:pointer;font-size:11px;white-space:nowrap;">收合</button>
    </div>
    <div id="ro-bot-body" style="margin-top:6px;">
      <label style="display:flex;align-items:center;gap:6px;margin-bottom:5px;cursor:pointer;">
        <input id="ro-bot-click" type="checkbox" style="margin:0;" />
        <span>自動結算／開寶箱</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;margin-bottom:5px;cursor:pointer;">
        <input id="ro-bot-card" type="checkbox" style="margin:0;" />
        <span>自動選卡／寶箱物品</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;margin-bottom:5px;cursor:pointer;">
        <input id="ro-bot-enter" type="checkbox" style="margin:0;" />
        <span>廣場自動找遠征隊長</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;margin-bottom:6px;cursor:pointer;">
        <input id="ro-bot-move" type="checkbox" style="margin:0;" />
        <span>自動繞圈走位 (WASD)</span>
      </label>
      <div style="margin-bottom:6px;">
        <div style="font-size:10px;color:#94a3b8;margin-bottom:2px;">額外優先關鍵字（逗號分隔）：</div>
        <input id="ro-bot-kw" type="text" placeholder="例如：天使之賜福, 關卡名稱" style="width:100%;box-sizing:border-box;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:5px;padding:3px 5px;font-size:11px;" />
      </div>
      <div id="ro-bot-status" style="font-size:10px;color:#cbd5e1;background:rgba(15,23,42,0.75);padding:4px 6px;border-radius:5px;word-break:break-all;">狀態：待機中</div>
    </div>
  `;

  const applyPosition = () => {
    const pad = 8;
    const maxW = Math.max(pad, window.innerWidth - panel.offsetWidth - pad);
    const maxH = Math.max(pad, window.innerHeight - panel.offsetHeight - pad);
    if (typeof cfg.posX === 'number' && typeof cfg.posY === 'number') {
      const x = Math.min(Math.max(pad, cfg.posX), maxW);
      const y = Math.min(Math.max(pad, cfg.posY), maxH);
      panel.style.left = `${x}px`;
      panel.style.top = `${y}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    } else {
      panel.style.right = '10px';
      panel.style.bottom = '10px';
      panel.style.left = 'auto';
      panel.style.top = 'auto';
    }
  };

  const mount = () => {
    if (document.body && !document.getElementById('ro-autobot-panel')) {
      document.body.appendChild(panel);
      syncUI();
    }
  };

  const elHeader = panel.querySelector('#ro-bot-header');
  const elTitle = panel.querySelector('#ro-bot-title');
  const elClick = panel.querySelector('#ro-bot-click');
  const elCard = panel.querySelector('#ro-bot-card');
  const elEnter = panel.querySelector('#ro-bot-enter');
  const elMove = panel.querySelector('#ro-bot-move');
  const elKw = panel.querySelector('#ro-bot-kw');
  const elStatus = panel.querySelector('#ro-bot-status');
  const elBody = panel.querySelector('#ro-bot-body');
  const elMin = panel.querySelector('#ro-bot-min');

  const setStatus = (msg) => {
    elStatus.textContent = `狀態：${msg}`;
  };

  const syncUI = () => {
    elClick.checked = !!cfg.autoClick;
    elCard.checked = !!cfg.autoCard;
    elEnter.checked = !!cfg.autoEnter;
    elMove.checked = !!cfg.autoMove;
    elKw.value = cfg.customKeywords || '';
    if (cfg.minimized) {
      elBody.style.display = 'none';
      panel.style.width = 'auto';
      panel.style.padding = '5px 8px';
      panel.style.borderRadius = '999px';
      elTitle.textContent = '掛機 v10';
      elMin.textContent = '開';
      elMin.style.padding = '1px 6px';
    } else {
      elBody.style.display = 'block';
      panel.style.width = '206px';
      panel.style.padding = '8px 10px';
      panel.style.borderRadius = '10px';
      elTitle.textContent = 'RO 掛機助手 v10';
      elMin.textContent = '收合';
      elMin.style.padding = '2px 7px';
    }
    requestAnimationFrame(applyPosition);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  // --- Dragging (Mouse + Touch via Pointer Events) ---
  let dragState = null;

  elHeader.addEventListener('pointerdown', (e) => {
    const rect = panel.getBoundingClientRect();
    const isMinBtn = e.target === elMin || elMin.contains(e.target);
    dragState = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
      isMinBtn
    };
    if (!isMinBtn) {
      try { elHeader.setPointerCapture(e.pointerId); } catch (_) {}
    }
  });

  elHeader.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.id) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) > 5) {
      dragState.moved = true;
    }
    if (dragState.moved) {
      const pad = 6;
      const maxW = Math.max(pad, window.innerWidth - panel.offsetWidth - pad);
      const maxH = Math.max(pad, window.innerHeight - panel.offsetHeight - pad);
      const nx = Math.min(Math.max(pad, dragState.origLeft + dx), maxW);
      const ny = Math.min(Math.max(pad, dragState.origTop + dy), maxH);
      cfg.posX = nx;
      cfg.posY = ny;
      panel.style.left = `${nx}px`;
      panel.style.top = `${ny}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    }
  });

  const endDrag = (e) => {
    if (!dragState || e.pointerId !== dragState.id) return;
    const wasMoved = dragState.moved;
    const isMinBtn = dragState.isMinBtn;
    dragState = null;
    if (wasMoved) {
      saveCfg();
      e.preventDefault();
    } else if (isMinBtn) {
      cfg.minimized = !cfg.minimized;
      saveCfg();
      syncUI();
    }
  };

  elHeader.addEventListener('pointerup', endDrag);
  elHeader.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', applyPosition);

  elClick.addEventListener('change', () => {
    cfg.autoClick = elClick.checked;
    saveCfg();
  });
  elCard.addEventListener('change', () => {
    cfg.autoCard = elCard.checked;
    saveCfg();
  });
  elEnter.addEventListener('change', () => {
    cfg.autoEnter = elEnter.checked;
    if (!cfg.autoEnter && walkingRight) stopWalkRight();
    saveCfg();
  });
  elMove.addEventListener('change', () => {
    cfg.autoMove = elMove.checked;
    if (!cfg.autoMove) releaseAllMoveKeys();
    saveCfg();
  });
  elKw.addEventListener('input', () => {
    cfg.customKeywords = elKw.value;
    saveCfg();
  });

  // --- Full Pointer + Mouse + Click Dispatch ---
  const realClickAt = (el, cx, cy) => {
    const common = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: cx,
      clientY: cy,
      button: 0,
      buttons: 1
    };
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    } catch (_) {}
    el.dispatchEvent(new MouseEvent('mousedown', common));
    try {
      el.dispatchEvent(new PointerEvent('pointerup', { ...common, buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    } catch (_) {}
    el.dispatchEvent(new MouseEvent('mouseup', { ...common, buttons: 0 }));
    el.dispatchEvent(new MouseEvent('click', { ...common, buttons: 0 }));
  };

  const realClick = (el) => {
    const rect = el.getBoundingClientRect();
    realClickAt(el, rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (typeof el.click === 'function') el.click();
  };

  const pressKey = (key, code, keyCode) => {
    const opts = { key, code, keyCode, which: keyCode, bubbles: true, cancelable: true };
    const target = document.activeElement && document.activeElement !== document.body
      ? document.activeElement
      : document.body;
    if (target) target.dispatchEvent(new KeyboardEvent('keydown', opts));
    document.dispatchEvent(new KeyboardEvent('keydown', opts));
    window.dispatchEvent(new KeyboardEvent('keydown', opts));
    setTimeout(() => {
      if (target) target.dispatchEvent(new KeyboardEvent('keyup', opts));
      document.dispatchEvent(new KeyboardEvent('keyup', opts));
      window.dispatchEvent(new KeyboardEvent('keyup', opts));
    }, 60);
  };

  const KEY_MAP = {
    w: { key: 'w', code: 'KeyW', keyCode: 87 },
    a: { key: 'a', code: 'KeyA', keyCode: 65 },
    s: { key: 's', code: 'KeyS', keyCode: 83 },
    d: { key: 'd', code: 'KeyD', keyCode: 68 }
  };

  const dispatchKey = (type, k) => {
    const info = KEY_MAP[k];
    if (!info) return;
    const ev = new KeyboardEvent(type, {
      key: info.key,
      code: info.code,
      keyCode: info.keyCode,
      which: info.keyCode,
      bubbles: true,
      cancelable: true
    });
    window.dispatchEvent(ev);
    document.dispatchEvent(ev);
  };

  const stopWalkRight = () => {
    if (walkingRight) {
      dispatchKey('keyup', 'd');
      walkingRight = false;
    }
  };

  const isVisible = (el) => {
    if (!el || panel.contains(el)) return false;
    if (el.disabled) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 12 && rect.height > 12;
  };

  const getCustomKeywords = () =>
    (cfg.customKeywords || '')
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);

  const isInSquare = () => {
    const txt = document.body ? document.body.innerText : '';
    return txt.includes('與Ms008交談') || txt.includes('與隊長交談') || txt.includes('與遠征隊長交談');
  };

  const tryAutoClick = () => {
    const now = Date.now();
    const candidates = Array.from(
      document.querySelectorAll(
        'button, [role="button"], a.btn, .button, [class*="card"], [class*="choice"], [class*="option"], [class*="reward"]'
      )
    )
      .filter(isVisible)
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return ra.width * ra.height - rb.width * rb.height;
      });

    // 1. 優先處理畫面上的彈窗按鈕（包含「前往野外」、「出發」、技能卡片、結算「返回角色」等）
    if (now - lastClickTime >= 1200 && (cfg.autoClick || cfg.autoCard || cfg.autoEnter)) {
      const keywords = [...getCustomKeywords(), ...BASE_CLICK_KEYWORDS];
      for (const kw of keywords) {
        const match = candidates.find((el) => {
          const text = (el.innerText || el.textContent || '').trim();
          return text && text.length <= 300 && text.includes(kw);
        });
        if (match) {
          const text = (match.innerText || match.textContent || '').trim();
          stopWalkRight();
          realClick(match);
          const cardNumMatch = text.match(/^([123])\b/);
          if (cardNumMatch) {
            const n = cardNumMatch[1];
            pressKey(n, `Digit${n}`, 48 + Number(n));
          }
          lastClickTime = now;
          const t = new Date().toTimeString().slice(0, 8);
          setStatus(`已點擊「${text.slice(0, 15)}」(${t})`);
          return;
        }
      }
    }

    // 2. 廣場自動找「隊長」並打開關卡選單（只有在沒有「出發／前往野外」視窗時才執行）
    if (cfg.autoEnter) {
      const captainBtn = candidates.find((el) => {
        const t = (el.innerText || el.textContent || '').trim();
        return t.includes('與隊長交談') || t.includes('與遠征隊長交談');
      });
      if (captainBtn) {
        stopWalkRight();
        if (now - lastClickTime >= 1200) {
          realClick(captainBtn);
          pressKey(' ', 'Space', 32);
          lastClickTime = now;
          const t = new Date().toTimeString().slice(0, 8);
          setStatus(`已與隊長交談 (${t})`);
        }
        return;
      }

      const ms008Btn = candidates.find((el) => {
        const t = (el.innerText || el.textContent || '').trim();
        return t.includes('與Ms008交談');
      });
      if (ms008Btn) {
        if (!walkingRight) {
          dispatchKey('keydown', 'd');
          walkingRight = true;
          const canvas = document.querySelector('canvas');
          if (canvas) {
            realClickAt(canvas, window.innerWidth * 0.72, window.innerHeight * 0.55);
          }
          setStatus('廣場往右走找隊長...');
        }
        return;
      } else if (walkingRight) {
        stopWalkRight();
      }
    } else if (walkingRight) {
      stopWalkRight();
    }

    // 3. 若無指定技能匹配，改按數字鍵 1 選第一張卡
    if (now - lastClickTime >= 1200 && cfg.autoCard) {
      const bodyText = document.body ? document.body.innerText : '';
      if (bodyText.includes('選一張卡片')) {
        pressKey('1', 'Digit1', 49);
        lastClickTime = now;
        const t = new Date().toTimeString().slice(0, 8);
        setStatus(`已按數字 1 選卡 (${t})`);
        return;
      }
    }
  };

  setInterval(tryAutoClick, 500);

  // --- Auto-Move (8-direction WASD circle, paused in Prontera Square) ---
  const DIR_STEPS = [
    ['w'],
    ['w', 'd'],
    ['d'],
    ['s', 'd'],
    ['s'],
    ['s', 'a'],
    ['a'],
    ['w', 'a']
  ];

  let activeKeys = new Set();
  let stepIdx = 0;

  const releaseAllMoveKeys = () => {
    for (const k of activeKeys) {
      dispatchKey('keyup', k);
    }
    activeKeys.clear();
  };

  setInterval(() => {
    if (!cfg.autoMove || isInSquare()) {
      if (activeKeys.size > 0) releaseAllMoveKeys();
      return;
    }
    const nextKeys = new Set(DIR_STEPS[stepIdx % DIR_STEPS.length]);
    for (const k of activeKeys) {
      if (!nextKeys.has(k)) dispatchKey('keyup', k);
    }
    for (const k of nextKeys) {
      if (!activeKeys.has(k)) dispatchKey('keydown', k);
    }
    activeKeys = nextKeys;
    stepIdx = (stepIdx + 1) % DIR_STEPS.length;
  }, 450);

  window.addEventListener('blur', () => {
    releaseAllMoveKeys();
    stopWalkRight();
  });
})();
