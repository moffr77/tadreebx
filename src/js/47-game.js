/* ============================================================
   47-game — «ركض سريع»: لعبة مستقلة (run.html + run.js + fonts/)
   بتتفتح في طبقة فوق التطبيق عشان الطالب يرجع بزرار واحد،
   ومسارها نسبي فبتشتغل أوفلاين جوّه الـAPK ومن الموقع.
   ============================================================ */
function openGame() {
  if (window.HIDDEN && !HIDDEN.gameNewBank) {
    if (document.getElementById('txGame')) return;
    var soon = document.createElement('div');
    soon.id = 'txGame';
    soon.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0b1220;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;text-align:center;color:#e5e7eb;font:600 16px/1.9 system-ui,sans-serif';
    soon.innerHTML = '<div style="font-size:40px;margin-bottom:10px">🏃</div>أسئلة اللعبة بتنزل قريب' +
      '<div style="margin-top:10px;font-weight:400;font-size:13.5px;color:#9aa4b2;line-height:1.9">بنولّدها من كتب الوزارة وبنراجعها قبل ما تنزل. لحد ساعتها تقدر تذاكر من الدروس والسبورة.</div>' +
      '<button type="button" id="txGameBack" style="margin-top:22px;background:#22C55E;color:#08120a;border:0;border-radius:999px;padding:11px 22px;font:700 14px system-ui,sans-serif">رجوع للتطبيق</button>';
    document.body.appendChild(soon);
    var bk = document.getElementById('txGameBack');
    if (bk) bk.onclick = function () { soon.remove(); };
    return;
  }
  if (document.getElementById('txGame')) return;
  var host = document.createElement('div');
  host.id = 'txGame';
  host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0b1220;display:flex;flex-direction:column';
  var bar = document.createElement('div');
  bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#0b1220;color:#e5e7eb;font:600 14px/1.4 system-ui,sans-serif';
  bar.innerHTML = '<span>🏃 ركض سريع</span>';
  var close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'رجوع للتطبيق';
  close.style.cssText = 'background:#22C55E;color:#08120a;border:0;border-radius:999px;padding:7px 14px;font:700 13px system-ui,sans-serif';
  close.onclick = function () { host.remove(); };
  bar.appendChild(close);
  var frame = document.createElement('iframe');
  frame.src = 'game/run.html';
  frame.title = 'ركض سريع';
  frame.style.cssText = 'flex:1;width:100%;border:0;background:#0b1220';
  host.appendChild(bar);
  host.appendChild(frame);
  document.body.appendChild(host);
  try { history.pushState({ game: 1 }, '', location.hash); } catch (e) {}
}
