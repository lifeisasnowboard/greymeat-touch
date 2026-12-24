/* Greymeat WebGL on-screen touch controls (keyboard + mouse synthesis) */
(function () {
  'use strict';

  var IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 ||
                 /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  var canvasEl = null;
  var unity = null;
  var sensitivity = 1.8;

  var KEY = {
    KeyW: [87, 'w'], KeyA: [65, 'a'], KeyS: [83, 's'], KeyD: [68, 'd'],
    ShiftLeft: [16, 'Shift'], Space: [32, ' '], KeyC: [67, 'c'],
    KeyE: [69, 'e'], KeyF: [70, 'f'], KeyR: [82, 'r'], KeyQ: [81, 'q'],
    KeyG: [71, 'g'], KeyV: [86, 'v'], KeyB: [66, 'b'], KeyX: [88, 'x'],
    Digit1: [49, '1'], Digit2: [50, '2'], Digit3: [51, '3'],
    Digit4: [52, '4'], Digit5: [53, '5'],
    Tab: [9, 'Tab'], Escape: [27, 'Escape'], F3: [114, 'F3'],
    Enter: [13, 'Enter'], ControlLeft: [17, 'Control']
  };
  var pressed = Object.create(null);

  function keyEvent(type, code) {
    var map = KEY[code];
    if (!map) return;
    var ev;
    try {
      ev = new KeyboardEvent(type, {
        bubbles: true, cancelable: true, view: window,
        key: (code === 'Space' ? ' ' : map[1]), code: code,
        keyCode: map[0], which: map[0]
      });
    } catch (e) {
      ev = document.createEvent('Event');
      ev.initEvent(type, true, true);
    }
    try { Object.defineProperty(ev, 'keyCode', { get: function () { return map[0]; } }); } catch (e) {}
    try { Object.defineProperty(ev, 'which', { get: function () { return map[0]; } }); } catch (e) {}
    try { Object.defineProperty(ev, 'charCode', { get: function () { return 0; } }); } catch (e) {}
    // Unity WebGL listens on document/window; dispatch on document with bubbles so both see it.
    document.dispatchEvent(ev);
  }

  function pressKey(code) {
    if (!KEY[code] || pressed[code]) return;
    pressed[code] = true;
    keyEvent('keydown', code);
  }

  function releaseKey(code) {
    if (!KEY[code] || !pressed[code]) return;
    pressed[code] = false;
    keyEvent('keyup', code);
  }

  function releaseAll() {
    Object.keys(pressed).forEach(releaseKey);
  }

  function mouseEvent(type, opt) {
    if (!canvasEl) return;
    opt = opt || {};
    var rect = canvasEl.getBoundingClientRect();
    var cx = (opt.clientX !== undefined) ? opt.clientX : (rect.left + rect.width / 2);
    var cy = (opt.clientY !== undefined) ? opt.clientY : (rect.top + rect.height / 2);
    var ev;
    try {
      ev = new MouseEvent(type, {
        bubbles: true, cancelable: true, view: window, detail: 1,
        screenX: cx, screenY: cy, clientX: cx, clientY: cy,
        button: opt.button || 0, buttons: opt.buttons || 0
      });
    } catch (e) {
      ev = document.createEvent('MouseEvents');
      ev.initMouseEvent(type, true, true, window, 1, cx, cy, cx, cy, false, false, false, false,
        opt.button || 0, null);
    }
    var mx = opt.mx || 0, my = opt.my || 0;
    try { Object.defineProperty(ev, 'movementX', { get: function () { return mx; } }); } catch (e) {}
    try { Object.defineProperty(ev, 'movementY', { get: function () { return my; } }); } catch (e) {}
    canvasEl.dispatchEvent(ev);
  }

  function fireDown(button) { mouseEvent('mousedown', { button: button, buttons: button === 2 ? 2 : 1 }); }
  function fireUp(button) { mouseEvent('mouseup', { button: button, buttons: 0 }); }
  function tapFire(button) { fireDown(button); setTimeout(function () { fireUp(button); }, 70); }

  // tap at a concrete screen position (for menus / uGUI buttons)
  function tapAt(button, x, y) {
    mouseEvent('mousemove', { clientX: x, clientY: y, mx: 0, my: 0, button: 0, buttons: 0 });
    mouseEvent('mousedown', { clientX: x, clientY: y, button: button, buttons: button === 2 ? 2 : 1 });
    setTimeout(function () {
      mouseEvent('mouseup', { clientX: x, clientY: y, button: button, buttons: 0 });
    }, 70);
  }

  function holdButton(el, down, up) {
    var pid = null;
    el.addEventListener('pointerdown', function (e) {
      if (pid !== null) return;
      pid = e.pointerId;
      try { el.setPointerCapture(pid); } catch (err) {}
      el.classList.add('active');
      down();
      e.preventDefault();
      e.stopPropagation();
    });
    function end(e) {
      if (e && e.pointerId !== undefined && e.pointerId !== pid) return;
      if (pid === null) return;
      pid = null;
      el.classList.remove('active');
      up();
      if (e) { e.preventDefault(); e.stopPropagation(); }
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function buildUI() {
    if (document.getElementById('touch-root')) return;
    var root = document.createElement('div');
    root.id = 'touch-root';
    root.innerHTML = [
      '<div id="look-zone"></div>',

      '<div id="tpad-left">',
      '  <button class="tkey" data-code="KeyW">W</button>',
      '  <button class="tkey" data-code="KeyA">A</button>',
      '  <button class="tkey" data-code="KeyS">S</button>',
      '  <button class="tkey" data-code="KeyD">D</button>',
      '</div>',

      '<div id="tpad-mid">',
      '  <button class="tkey" data-code="ShiftLeft">跑</button>',
      '  <button class="tkey" data-code="Space">跳</button>',
      '  <button class="tkey" data-code="KeyC">蹲</button>',
      '</div>',

      '<div id="tpad-right">',
      '  <button class="tkey" data-code="KeyE">E</button>',
      '  <button class="tkey" data-code="KeyF">F</button>',
      '  <button class="tkey" data-code="KeyR">R</button>',
      '  <button class="tkey" data-code="KeyQ">Q</button>',
      '  <button class="tkey" data-code="Digit1">1</button>',
      '  <button class="tkey" data-code="Digit2">2</button>',
      '  <button class="tkey" data-code="KeyG">G</button>',
      '  <button class="tkey" data-code="Tab">Tab</button>',
      '  <button class="tkey" data-code="Escape">Esc</button>',
      '  <button class="tkey" data-code="F3">F3</button>',
      '</div>',

      '<div id="tpad-fire">',
      '  <button class="tact" id="btn-fire">攻击</button>',
      '  <button class="tact alt" id="btn-rmb">右键</button>',
      '</div>',

      '<div id="tpad-settings">',
      '  <button id="btn-pads">键</button>',
      '  <button id="btn-gear">⚙</button>',
      '</div>',

      '<div id="touch-panel">',
      '  <label>视角灵敏度 <b id="sens-val">1.8</b><input id="sens-range" type="range" min="0.5" max="4" step="0.1" value="1.8"></label>',
      '  <label>渲染清晰度 <select id="dpr-sel" style="margin-left:6px">',
      '    <option value="device">设备(native)</option>',
      '    <option value="1">1x</option>',
      '    <option value="2">2x</option>',
      '    <option value="3">3x</option>',
      '  </select></label>',
      '  <div>左半屏拖动 = 转动视角 / 轻点 = 攻击</div>',
      '  <div>左下方 WASD、跑、跳、蹲；右下方功能键</div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(root);

    // keyboard buttons
    Array.prototype.forEach.call(root.querySelectorAll('.tkey'), function (btn) {
      var code = btn.getAttribute('data-code');
      holdButton(btn,
        function () { pressKey(code); },
        function () { releaseKey(code); });
    });

    // mouse buttons
    holdButton(document.getElementById('btn-fire'),
      function () { fireDown(0); }, function () { fireUp(0); });
    holdButton(document.getElementById('btn-rmb'),
      function () { fireDown(2); }, function () { fireUp(2); });

    // look / tap zone
    var look = document.getElementById('look-zone');
    var lookPid = null, lastX = 0, lastY = 0, moved = 0, downT = 0;
    look.addEventListener('pointerdown', function (e) {
      if (lookPid !== null) return;
      lookPid = e.pointerId;
      lastX = e.clientX; lastY = e.clientY; moved = 0; downT = Date.now();
      try { look.setPointerCapture(lookPid); } catch (err) {}
      mouseEvent('mousemove', { clientX: e.clientX, clientY: e.clientY, mx: 0, my: 0, button: 0, buttons: 0 });
      e.preventDefault();
    });
    look.addEventListener('pointermove', function (e) {
      if (e.pointerId !== lookPid) return;
      var dx = (e.clientX - lastX) * sensitivity;
      var dy = (e.clientY - lastY) * sensitivity;
      lastX = e.clientX; lastY = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (dx !== 0 || dy !== 0) {
        mouseEvent('mousemove', { clientX: e.clientX, clientY: e.clientY, mx: dx, my: dy, button: 0, buttons: 1 });
      }
      e.preventDefault();
    });
    function lookEnd(e) {
      if (e.pointerId !== lookPid) return;
      lookPid = null;
      if (moved < 14 && Date.now() - downT < 400) tapAt(0, e.clientX, e.clientY);
      e.preventDefault();
    }
    look.addEventListener('pointerup', lookEnd);
    look.addEventListener('pointercancel', lookEnd);

    // settings
    var panel = document.getElementById('touch-panel');
    document.getElementById('btn-gear').addEventListener('click', function (e) {
      panel.classList.toggle('open');
      e.stopPropagation();
    });
    document.getElementById('btn-pads').addEventListener('click', function (e) {
      root.classList.toggle('hidden-pads');
      e.stopPropagation();
    });
    var range = document.getElementById('sens-range');
    var sensVal = document.getElementById('sens-val');
    range.addEventListener('input', function () {
      sensitivity = parseFloat(range.value);
      sensVal.textContent = sensitivity.toFixed(1);
    });
    panel.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    var dprSel = document.getElementById('dpr-sel');
    if (dprSel) {
      var md = /[?&]dpr=([0-9.]+)/.exec(location.search);
      dprSel.value = md ? md[1] : 'device';
      dprSel.addEventListener('change', function () {
        var v = dprSel.value;
        var u = location.href.replace(/([?&])dpr=[^&]*/g, '').replace(/[?&]$/, '');
        if (v !== 'device') {
          u += (u.indexOf('?') >= 0 ? '&' : '?') + 'dpr=' + v;
        }
        location.href = u;
      });
    }

    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAll(); });
  }

  window.__onUnityReady = function (instance, canvas) {
    unity = instance;
    canvasEl = canvas;
  };

  // Create UI immediately (works even while Unity loads).
  function init() {
    if (!IS_TOUCH) return; // desktop: leave page untouched
    buildUI();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
