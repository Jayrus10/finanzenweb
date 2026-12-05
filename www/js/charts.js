(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const F = FZ.I18n.FormatUtils;

  function themeColors() {
    const cs = getComputedStyle(document.documentElement);
    const get = (name, fb) => (cs.getPropertyValue(name) || "").trim() || fb;
    return {
      text: get("--fz-on-surface", "#0F172A"),
      muted: get("--fz-on-surface-variant", "#64748B"),
      grid: get("--fz-outline-soft", "#E2E8F0"),
      primary: get("--fz-primary", "#007BFF"),
      surface: get("--fz-surface", "#FFFFFF"),
      surfaceVar: get("--fz-surface-variant", "#F1F5F9"),
      income: get("--fz-income", "#10B981"),
      expense: get("--fz-expense", "#EF4444"),
      warning: get("--fz-warning", "#F59E0B")
    };
  }

  function setupCanvas(canvas) {
    const dpr = Math.min(global.devicePixelRatio || 1, 2.5);
    const w = Math.max(240, canvas.clientWidth || 320);
    const h = Math.max(130, canvas.clientHeight || 240);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function fmtVal(val, settings, isPercent) {
    if (isPercent) return `${Number(val || 0).toFixed(1)}%`;
    return F.formatMoneyShort(val, settings);
  }

  function drawEmpty(ctx, w, h, colors, label) {
    ctx.fillStyle = colors.muted;
    ctx.font = "600 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label || "—", w / 2, h / 2);
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    if (w <= 0 || h <= 0) return;
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
    ctx.fill();
  }

  function renderQuick30Chart(canvas, days, settings, tooltipEl, activeIdx) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const colors = themeColors();
    if (!days || days.length === 0 || days.every((d) => d.expense === 0 && d.income === 0)) {
      drawEmpty(ctx, w, h, colors, settings.language === "EN" ? "No activity in last 30 days" : "Sin actividad en últimos 30 días");
      canvas._fzHitTest = null;
      return;
    }

    const padL = 8, padR = 8, padT = 12, padB = 22;
    const cw = w - padL - padR;
    const ch = h - padT - padB;
    const maxV = Math.max(10, ...days.map((d) => d.expense));
    const slotW = cw / days.length;
    const barW = Math.max(3, slotW * 0.62);

    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT + ch);
    ctx.lineTo(w - padR, padT + ch);
    ctx.stroke();

    days.forEach((d, i) => {
      const barH = Math.max(d.expense > 0 ? 4 : 2, (d.expense / maxV) * (ch - 4));
      const x = padL + i * slotW + (slotW - barW) / 2;
      const y = padT + ch - barH;
      const isSelected = activeIdx === i;
      ctx.fillStyle = d.expense > 0
        ? (isSelected ? colors.warning : colors.primary)
        : colors.grid;
      drawRoundRect(ctx, x, y, barW, barH, 3);

      if (i === 0 || i === 14 || i === 29) {
        ctx.fillStyle = colors.muted;
        ctx.font = "500 10px Inter, sans-serif";
        ctx.textAlign = i === 0 ? "left" : (i === 29 ? "right" : "center");
        ctx.fillText(d.label, i === 0 ? x : (i === 29 ? x + barW : x + barW / 2), h - 6);
      }
    });

    canvas._fzHitTest = (px) => {
      const idx = Math.max(0, Math.min(days.length - 1, Math.floor((px - padL) / slotW)));
      const d = days[idx];
      if (tooltipEl) {
        const expStr = F.formatMoney(d.expense, settings);
        const incStr = d.income > 0 ? ` · +${F.formatMoney(d.income, settings)}` : "";
        tooltipEl.textContent = `${d.label}: -${expStr}${incStr}`;
      }
      return idx;
    };
  }

  function renderMainChart(canvas, chartData, settings, tooltipEl, activeIdx) {
    if (!canvas || !chartData) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const colors = themeColors();
    const lang = settings.language || "ES";
    const emptyMsg = lang === "EN" ? "No data for this period" : "Sin datos suficientes en este periodo";

    const type = chartData.renderType;
    canvas._fzHitTest = null;

    if (type === "grouped_bar") {
      const labels = chartData.labels || [];
      const series = chartData.series || [];
      const flat = [];
      series.forEach((s) => s.values.forEach((v) => flat.push(v)));
      if (!labels.length || flat.every((v) => v === 0)) {
        drawEmpty(ctx, w, h, colors, emptyMsg);
        return;
      }
      const maxV = Math.max(1, ...flat);
      const padL = 56, padR = 14, padT = 18, padB = 30;
      const cw = w - padL - padR;
      const ch = h - padT - padB;

      // Grid lines
      for (let g = 0; g <= 4; g++) {
        const y = padT + (ch * g) / 4;
        const val = maxV * (1 - g / 4);
        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillStyle = colors.muted;
        ctx.font = "500 10.5px JetBrains Mono, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(fmtVal(val, settings, false), padL - 6, y);
      }

      const groupW = cw / labels.length;
      const innerW = Math.min(groupW * 0.72, 48);
      const eachW = Math.max(5, (innerW - (series.length - 1) * 3) / series.length);

      labels.forEach((lbl, idx) => {
        const gx = padL + idx * groupW + (groupW - innerW) / 2;
        if (activeIdx === idx) {
          ctx.fillStyle = "rgba(0, 123, 255, 0.08)";
          ctx.fillRect(padL + idx * groupW + 2, padT, groupW - 4, ch);
        }
        series.forEach((s, si) => {
          const val = Math.max(0, s.values[idx] || 0);
          const bh = val > 0 ? Math.max(3, (val / maxV) * ch) : 0;
          const bx = gx + si * (eachW + 3);
          const by = padT + ch - bh;
          ctx.fillStyle = s.color;
          drawRoundRect(ctx, bx, by, eachW, bh, 4);
        });
        ctx.fillStyle = colors.muted;
        ctx.font = "600 11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(String(lbl).slice(0, 8), padL + idx * groupW + groupW / 2, padT + ch + 8);
      });

      canvas._fzHitTest = (px) => {
        const idx = Math.max(0, Math.min(labels.length - 1, Math.floor((px - padL) / groupW)));
        if (tooltipEl) {
          const parts = series.map((s) => `${s.name}: ${F.formatMoney(s.values[idx] || 0, settings)}`);
          tooltipEl.textContent = `${labels[idx]} — ${parts.join(" · ")}`;
        }
        return idx;
      };
      return;
    }

    if (type === "line") {
      const labels = chartData.labels || [];
      const series = chartData.series || [];
      const allVals = [];
      series.forEach((s) => s.values.forEach((v) => { if (v !== null && v !== undefined) allVals.push(v); }));
      if (chartData.targetLine !== undefined) allVals.push(chartData.targetLine);
      if (!labels.length || !allVals.length) {
        drawEmpty(ctx, w, h, colors, emptyMsg);
        return;
      }

      const minV = Math.min(0, ...allVals);
      const maxV = Math.max(minV + 10, ...allVals);
      const span = maxV - minV || 1;
      const padL = 56, padR = 16, padT = 18, padB = 30;
      const cw = w - padL - padR;
      const ch = h - padT - padB;
      const yFor = (v) => padT + ch - ((v - minV) / span) * ch;
      const xFor = (i) => padL + (labels.length === 1 ? cw / 2 : (i / (labels.length - 1)) * cw);

      for (let g = 0; g <= 4; g++) {
        const y = padT + (ch * g) / 4;
        const val = maxV - (span * g) / 4;
        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillStyle = colors.muted;
        ctx.font = "500 10.5px JetBrains Mono, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(fmtVal(val, settings, chartData.isPercent), padL - 6, y);
      }

      if (chartData.targetLine !== undefined) {
        const ty = yFor(chartData.targetLine);
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = colors.warning;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(padL, ty);
        ctx.lineTo(w - padR, ty);
        ctx.stroke();
        ctx.restore();
      }

      series.forEach((s) => {
        ctx.save();
        if (s.dashed) ctx.setLineDash([6, 4]);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = "round";
        ctx.beginPath();
        let started = false;
        const pts = [];
        s.values.forEach((v, i) => {
          if (v === null || v === undefined) return;
          const x = xFor(i);
          const y = yFor(v);
          pts.push({ x, y, v, i });
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();

        if (!s.dashed && pts.length > 1 && series.length === 1) {
          ctx.save();
          ctx.fillStyle = s.color + "22";
          ctx.beginPath();
          ctx.moveTo(pts[0].x, padT + ch);
          pts.forEach((p) => ctx.lineTo(p.x, p.y));
          ctx.lineTo(pts[pts.length - 1].x, padT + ch);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        pts.forEach((p) => {
          ctx.fillStyle = colors.surface;
          ctx.beginPath();
          ctx.arc(p.x, p.y, activeIdx === p.i ? 6 : 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        });
      });

      const step = Math.max(1, Math.ceil(labels.length / 8));
      labels.forEach((lbl, i) => {
        if (i % step === 0 || i === labels.length - 1) {
          ctx.fillStyle = colors.muted;
          ctx.font = "600 10.5px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(String(lbl), xFor(i), padT + ch + 8);
        }
      });

      canvas._fzHitTest = (px) => {
        const ratio = Math.max(0, Math.min(1, (px - padL) / Math.max(1, cw)));
        const idx = Math.round(ratio * (labels.length - 1));
        if (tooltipEl) {
          const parts = series
            .filter((s) => s.values[idx] !== null && s.values[idx] !== undefined)
            .map((s) => `${s.name}: ${chartData.isPercent ? F.formatPercent(s.values[idx]) : F.formatMoney(s.values[idx], settings)}`);
          tooltipEl.textContent = `${labels[idx]} — ${parts.join(" · ")}`;
        }
        return idx;
      };
      return;
    }

    if (type === "donut") {
      const slices = chartData.slices || [];
      const total = slices.reduce((a, s) => a + s.value, 0);
      if (!slices.length || total <= 0) {
        drawEmpty(ctx, w, h, colors, emptyMsg);
        return;
      }
      const cx = Math.min(w * 0.36, h * 0.52);
      const cy = h / 2;
      const outerR = Math.max(40, Math.min(cx - 14, cy - 14));
      const innerR = outerR * 0.56;
      let startAng = -Math.PI / 2;
      const arcs = [];

      slices.forEach((s, i) => {
        const ang = (s.value / total) * Math.PI * 2;
        const endAng = startAng + ang;
        const rBump = activeIdx === i ? 6 : 0;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, outerR + rBump, startAng, endAng);
        ctx.closePath();
        ctx.fill();
        arcs.push({ startAng, endAng, slice: s, index: i });
        startAng = endAng;
      });

      ctx.fillStyle = colors.surface;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = colors.text;
      ctx.font = "800 13px JetBrains Mono, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(F.formatMoneyShort(total, settings), cx, cy);

      // Right-side legend inside canvas
      const lx = cx + outerR + 20;
      if (w - lx > 90) {
        const topSlice = slices.slice(0, 6);
        let ly = Math.max(20, cy - (topSlice.length * 24) / 2);
        topSlice.forEach((s) => {
          const pct = ((s.value / total) * 100).toFixed(0);
          ctx.fillStyle = s.color;
          drawRoundRect(ctx, lx, ly, 10, 10, 3);
          ctx.fillStyle = colors.text;
          ctx.font = "600 11.5px Inter, sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillText(`${s.label.slice(0, 14)} (${pct}%)`, lx + 16, ly - 1);
          ly += 24;
        });
      }

      canvas._fzHitTest = (px, py) => {
        let ang = Math.atan2(py - cy, px - cx);
        if (ang < -Math.PI / 2) ang += Math.PI * 2;
        const hit = arcs.find((a) => ang >= a.startAng && ang <= a.endAng) || arcs[0];
        if (hit && tooltipEl) {
          const pct = ((hit.slice.value / total) * 100).toFixed(1);
          tooltipEl.textContent = `${hit.slice.label}: ${F.formatMoney(hit.slice.value, settings)} (${pct}%)`;
        }
        return hit ? hit.index : -1;
      };
      return;
    }

    if (type === "hbar") {
      const bars = chartData.bars || [];
      if (!bars.length) {
        drawEmpty(ctx, w, h, colors, emptyMsg);
        return;
      }
      const maxV = Math.max(1, ...bars.map((b) => b.value));
      const padL = 112, padR = 68, padT = 10, padB = 10;
      const rowH = (h - padT - padB) / bars.length;
      const barH = Math.min(20, rowH * 0.58);
      const cw = Math.max(40, w - padL - padR);

      bars.forEach((b, i) => {
        const y = padT + i * rowH + (rowH - barH) / 2;
        ctx.fillStyle = colors.text;
        ctx.font = "600 11.5px Inter, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(b.label.slice(0, 14), padL - 10, y + barH / 2);

        ctx.fillStyle = colors.surfaceVar;
        drawRoundRect(ctx, padL, y, cw, barH, 6);

        const bw = Math.max(6, (b.value / maxV) * cw);
        ctx.fillStyle = activeIdx === i ? colors.warning : b.color;
        drawRoundRect(ctx, padL, y, bw, barH, 6);

        ctx.fillStyle = colors.muted;
        ctx.font = "600 11px JetBrains Mono, monospace";
        ctx.textAlign = "left";
        ctx.fillText(F.formatMoneyShort(b.value, settings), padL + cw + 8, y + barH / 2);
      });

      canvas._fzHitTest = (_, py) => {
        const idx = Math.max(0, Math.min(bars.length - 1, Math.floor((py - padT) / rowH)));
        if (tooltipEl) tooltipEl.textContent = `${bars[idx].label}: ${F.formatMoney(bars[idx].value, settings)}`;
        return idx;
      };
      return;
    }

    if (type === "heatmap") {
      const cells = chartData.cells || [];
      const firstIso = chartData.firstIsoWeekday || 1;
      const maxV = Math.max(1, ...cells.map((c) => c.value));
      const cols = 7;
      const rows = Math.ceil((cells.length + firstIso - 1) / 7);
      const padL = 16, padR = 16, padT = 24, padB = 10;
      const cellW = (w - padL - padR) / cols;
      const cellH = Math.min(34, (h - padT - padB) / Math.max(1, rows));

      for (let d = 1; d <= 7; d++) {
        ctx.fillStyle = colors.muted;
        ctx.font = "700 10.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(FZ.I18n.DateUtils.weekdayShortByIso(d, lang), padL + (d - 1) * cellW + cellW / 2, 12);
      }

      const rects = [];
      cells.forEach((c, idx) => {
        const slot = idx + (firstIso - 1);
        const col = slot % 7;
        const row = Math.floor(slot / 7);
        const x = padL + col * cellW + 3;
        const y = padT + row * cellH + 3;
        const cw = cellW - 6;
        const ch = cellH - 6;
        const intensity = c.value <= 0 ? 0 : Math.min(1, 0.22 + (c.value / maxV) * 0.78);
        ctx.fillStyle = intensity === 0
          ? colors.surfaceVar
          : `rgba(239, 68, 68, ${intensity.toFixed(2)})`;
        drawRoundRect(ctx, x, y, cw, ch, 8);
        if (activeIdx === idx) {
          ctx.strokeStyle = colors.primary;
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, cw, ch);
        }
        ctx.fillStyle = intensity > 0.55 ? "#FFFFFF" : colors.text;
        ctx.font = "700 11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(c.day), x + cw / 2, y + ch / 2);
        rects.push({ x, y, cw, ch, c, idx });
      });

      canvas._fzHitTest = (px, py) => {
        const hit = rects.find((r) => px >= r.x && px <= r.x + r.cw && py >= r.y && py <= r.y + r.ch);
        if (hit && tooltipEl) {
          tooltipEl.textContent = `${FZ.I18n.DateUtils.formatDate(hit.c.dateKey, settings.dateFormat)}: ${F.formatMoney(hit.c.value, settings)}`;
          return hit.idx;
        }
        return -1;
      };
      return;
    }

    if (type === "waterfall") {
      const steps = chartData.steps || [];
      if (!steps.length || steps.every((s) => s.value === 0)) {
        drawEmpty(ctx, w, h, colors, emptyMsg);
        return;
      }
      const padL = 56, padR = 16, padT = 18, padB = 30;
      const cw = w - padL - padR;
      const ch = h - padT - padB;

      let running = 0;
      const boxes = [];
      let minV = 0, maxV = 10;
      steps.forEach((s) => {
        if (s.type === "start") {
          boxes.push({ label: s.label, low: 0, high: s.value, val: s.value, color: colors.income });
          running = s.value;
        } else if (s.type === "end") {
          boxes.push({ label: s.label, low: Math.min(0, s.value), high: Math.max(0, s.value), val: s.value, color: s.value >= 0 ? colors.primary : colors.expense });
        } else {
          const prev = running;
          running += s.value;
          boxes.push({
            label: s.label,
            low: Math.min(prev, running),
            high: Math.max(prev, running),
            val: s.value,
            color: s.type === "sav" ? "#0891B2" : colors.expense
          });
        }
      });
      boxes.forEach((b) => {
        if (b.low < minV) minV = b.low;
        if (b.high > maxV) maxV = b.high;
      });
      const span = Math.max(1, maxV - minV);
      const yFor = (v) => padT + ch - ((v - minV) / span) * ch;

      for (let g = 0; g <= 4; g++) {
        const y = padT + (ch * g) / 4;
        const val = maxV - (span * g) / 4;
        ctx.strokeStyle = colors.grid;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillStyle = colors.muted;
        ctx.font = "500 10px JetBrains Mono, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(F.formatMoneyShort(val, settings), padL - 6, y);
      }

      const slotW = cw / boxes.length;
      const barW = Math.min(48, slotW * 0.58);
      boxes.forEach((b, i) => {
        const x = padL + i * slotW + (slotW - barW) / 2;
        const yTop = yFor(b.high);
        const yBot = yFor(b.low);
        const bh = Math.max(4, yBot - yTop);
        ctx.fillStyle = activeIdx === i ? colors.warning : b.color;
        drawRoundRect(ctx, x, yTop, barW, bh, 5);
        ctx.fillStyle = colors.muted;
        ctx.font = "600 11px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(b.label.slice(0, 10), padL + i * slotW + slotW / 2, padT + ch + 8);
      });

      canvas._fzHitTest = (px) => {
        const idx = Math.max(0, Math.min(boxes.length - 1, Math.floor((px - padL) / slotW)));
        if (tooltipEl) tooltipEl.textContent = `${boxes[idx].label}: ${F.formatMoney(boxes[idx].val, settings)}`;
        return idx;
      };
      return;
    }

    drawEmpty(ctx, w, h, colors, emptyMsg);
  }

  function attachCanvasPointer(canvas, rerenderFn) {
    if (!canvas || canvas._fzBound) return;
    canvas._fzBound = true;
    const handle = (ev) => {
      if (!canvas._fzHitTest) return;
      const rect = canvas.getBoundingClientRect();
      const clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
      const clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
      const idx = canvas._fzHitTest(clientX - rect.left, clientY - rect.top);
      if (typeof rerenderFn === "function") rerenderFn(idx);
    };
    canvas.addEventListener("mousemove", handle);
    canvas.addEventListener("touchstart", handle, { passive: true });
    canvas.addEventListener("touchmove", handle, { passive: true });
    canvas.addEventListener("mouseleave", () => {
      if (typeof rerenderFn === "function") rerenderFn(-1);
    });
  }

  function downloadCanvasPng(canvas, filename) {
    if (!canvas) return false;
    const link = document.createElement("a");
    link.download = filename || "finanzen_chart.png";
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    setTimeout(() => document.body.removeChild(link), 150);
    return true;
  }

  FZ.Charts = {
    renderQuick30Chart,
    renderMainChart,
    attachCanvasPointer,
    downloadCanvasPng
  };
})(window);
