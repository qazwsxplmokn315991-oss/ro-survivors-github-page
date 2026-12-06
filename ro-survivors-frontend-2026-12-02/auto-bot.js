(() => {
  if (window.__roAutoBotLoaded) return;
  window.__roAutoBotLoaded = true;

  const STORAGE_KEY = 'ro_survivors_autobot_cfg_v1';
  const defaultCfg = {
    autoClick: false,
    autoCard: false,
    autoMove: false,
    customKeywords: '',
    minimized: false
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

  // 已幫你把指定的技能／寶箱／按鈕關鍵字排在最前面
  const BASE_CLICK_KEYWORDS = [
    '取得', '雙重詠唱', '冷卻', '範圍', '尋寶',
    '再來一局', '重新開始', '再次挑戰', '重新挑戰', '下一局',
    '開啟寶箱', '開寶箱', '打開寶箱', '開啟', '領取', '全部領取',
    '繼續', '確定', '確認',
    'Play Again', 'Try Again', 'Retry', 'Restart', 'Open', 'Claim', 'Continue'
  ];

  let lastClickTime = 0;

  // --- Floating UI Panel ---
  const panel = document.createElement('div');
  panel.id = 'ro-autobot-panel';
  panel.style.cssText = [
    'position:fixed',
    'right:14px',
    'bottom:14px',
    'z-index:2147483647',
    'width:256px',
    'background:rgba(18,20,28,0.92)',
    'color:#f1f5f9',
    'border:1px solid rgba(148,163,184,0.35)',
    'border-radius:10px',
    'padding:10px 12px',
    'font-family:system-ui,-apple-system,"Segoe UI",sans-serif',
    'font-size:13px',
    'line-height:1.45',
    'box-shadow:0 8px 24px rgba(0,0,0,0.45)',
    'backdrop-filter:blur(6px)',
    'user-select:none'
  ].join(';');

  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <strong style="font-size:13px;color:#38bdf8;">RO 掛機助手 v4</strong>
      <button id="ro-bot-min" type="button" style="background:#334155;color:#e2e8f0;border:none;border-radius:5px;padding:2px 8px;cursor:pointer;font-size:12px;">收合</button>
    </div>
    <div id="ro-bot-body">
      <label style="display:flex;align-items:center;gap:8px;margin-bottom:6px;cursor:pointer;">
        <input id="ro-bot-click" type="checkbox" />
        <span>自動重開／開寶箱</span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin-bottom:6px;cursor:pointer;">
        <input id="ro-bot-card" type="checkbox" />
        <span>自動選升級卡片／寶箱物品</span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin-bottom:8px;cursor:pointer;">
        <input id="ro-bot-move" type="checkbox" />
        <span>自動繞圈走位 (WASD)</span>
      </label>
      <div style="margin-bottom:8px;">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:3px;">額外優先關鍵字（逗號分隔）：</div>
        <input id="ro-bot-kw" type="text" placeholder="例如：天使之賜福, 神聖之光" style="width:100%;box-sizing:border-box;background:#0f172a;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:4px 6px;font-size:12px;" />
      </div>
      <div id="ro-bot-status" style="font-size:11px;color:#cbd5e1;background:rgba(15,23,42,0.75);padding:5px 7px;border-radius:6px;word-break:break-all;">狀態：待機中</div>
    </div>
  `;

  const mount = () => {
    if (document.body && !document.getElementById('ro-autobot-panel')) {
      document.body.appendChild(panel);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  const elClick = panel.querySelector('#ro-bot-click');
  const elCard = panel.querySelector('#ro-bot-card');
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
    elMove.checked = !!cfg.autoMove;
    elKw.value = cfg.customKeywords || '';
    elBody.style.display = cfg.minimized ? 'none' : 'block';
    elMin.textContent = cfg.minimized ? '展開' : '收合';
  };
  syncUI();

  elMin.addEventListener('click', () => {
    cfg.minimized = !cfg.minimized;
    saveCfg();
    syncUI();
  });
  elClick.addEventListener('change', () => {
    cfg.autoClick = elClick.checked;
    saveCfg();
  });
  elCard.addEventListener('change', () => {
    cfg.autoCard = elCard.checked;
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
  const realClick = (el) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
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

  const tryAutoClick = () => {
    const now = Date.now();
    if (now - lastClickTime < 1200) return;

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

    // 1. 優先匹配自訂關鍵字與 BASE_CLICK_KEYWORDS
    if (cfg.autoClick || cfg.autoCard) {
      const keywords = [...getCustomKeywords(), ...BASE_CLICK_KEYWORDS];
      for (const kw of keywords) {
        const match = candidates.find((el) => {
          const text = (el.innerText || el.textContent || '').trim();
          return text && text.length <= 300 && text.includes(kw);
        });
        if (match) {
          const text = (match.innerText || match.textContent || '').trim();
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

    // 2. 若無指定技能匹配，改按數字鍵 1 選第一張卡（不觸發遊戲全局隨機「自動技能」）
    if (cfg.autoCard) {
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

  // --- Auto-Move (8-direction WASD circle) ---
  const KEY_MAP = {
    w: { key: 'w', code: 'KeyW', keyCode: 87 },
    a: { key: 'a', code: 'KeyA', keyCode: 65 },
    s: { key: 's', code: 'KeyS', keyCode: 83 },
    d: { key: 'd', code: 'KeyD', keyCode: 68 }
  };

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

  const releaseAllMoveKeys = () => {
    for (const k of activeKeys) {
      dispatchKey('keyup', k);
    }
    activeKeys.clear();
  };

  setInterval(() => {
    if (!cfg.autoMove) {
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

  window.addEventListener('blur', releaseAllMoveKeys);
})();
