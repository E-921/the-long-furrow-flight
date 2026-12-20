// tutorial.js — the checkride: ten short lessons from contract board to
// logbook. Each step watches live state; progress survives in the save.

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

export const TUTORIAL_STEPS = Object.freeze([
  {
    key: 'pick-contract', title: 'Pick a contract',
    action: 'Choose a field on the contract board. Wind and light are printed on the card.',
    hint: 'Early contracts are calm and close to the strip.',
    check: (s) => Boolean(s.contractId || s.selectedContract || s.contract),
  },
  {
    key: 'throttle-up', title: 'Bring the power in',
    action: 'Advance the throttle (W / ↑) until the radial is singing.',
    hint: 'Full throttle heats the engine — use it, then ease off.',
    check: (s) => num(s.throttle) > 0.55,
  },
  {
    key: 'lift-off', title: 'Lift off the dirt',
    action: 'Roll down the strip and ease back once the tail is up.',
    hint: 'A heavy chemical load bends the climb. Give her room.',
    check: (s) => Boolean(s.airborne) || num(s.altFt) > 25,
  },
  {
    key: 'bank-turn', title: 'Bank toward the field',
    action: 'Bank with A/D or ←/→ and turn onto the target field.',
    hint: 'Steep bank at low speed invites a stall. Keep speed on.',
    check: (s) => Math.abs(num(s.bankDeg ?? s.bank)) > 18,
  },
  {
    key: 'line-up-gate', title: 'Line up the gate',
    action: 'Fly through the lit gate ring, low over the field.',
    hint: 'The ring marks the start of a spray pass.',
    check: (s) => num(s.gatesPassed ?? s.gateCount) >= 1,
  },
  {
    key: 'spray-pass', title: 'Spray the swath',
    action: 'Hold SPACE (or the mouse) inside the swath to spray.',
    hint: 'Wind walks the plume sideways — aim upwind of the strip.',
    check: (s) => Boolean(s.sprayOn || s.spraying) || num(s.coverage) > 0.02,
  },
  {
    key: 'mind-drift', title: 'Mind the drift',
    action: 'Offset the next pass so the drift lands on bare crop, not the ditch.',
    hint: 'The drift guide previews where the plume will settle.',
    check: (s) => num(s.passesDone ?? s.passesCompleted) >= 1 || num(s.coverage) > 0.3,
  },
  {
    key: 'finish-passes', title: 'Finish the passes',
    action: 'Complete all three passes before fuel or light runs out.',
    hint: 'Watch the fuel gauge and the sun, not just the field.',
    check: (s) => num(s.passesDone ?? s.passesCompleted) >= 3 || num(s.coverage) > 0.8,
  },
  {
    key: 'land-strip', title: 'Land on the strip',
    action: 'Line up with the strip lights, two white and two red, and settle her on.',
    hint: 'A firm arrival is fine. A hard one bends the gear.',
    check: (s) => Boolean(s.landed) || Boolean(s.contractComplete),
  },
  {
    key: 'read-logbook', title: 'Read the logbook',
    action: 'Check your grade and recorder trace, then spend bushels on a refit.',
    hint: 'S is the seal to chase; the ghost shows your best line.',
    check: (s) => Boolean(s.logbookSeen || s.refitBought || s.screen === 'logbook'),
  },
]);

export function tutorialStep(key) {
  return TUTORIAL_STEPS.find((step) => step.key === key) || null;
}

/**
 * Progress from live state plus ids already banked in the save.
 * A step counts when banked earlier or satisfied right now.
 */
export function tutorialProgress(state = {}, doneIds = []) {
  const banked = new Set(Array.isArray(doneIds) ? doneIds : []);
  const completedKeys = [];
  for (const step of TUTORIAL_STEPS) {
    let satisfied = banked.has(step.key);
    if (!satisfied) {
      try { satisfied = Boolean(step.check(state || {})); } catch { satisfied = false; }
    }
    if (satisfied) completedKeys.push(step.key);
  }
  const next = TUTORIAL_STEPS.find((step) => !completedKeys.includes(step.key)) || null;
  return {
    done: completedKeys.length,
    total: TUTORIAL_STEPS.length,
    fraction: completedKeys.length / TUTORIAL_STEPS.length,
    completedKeys,
    next,
    complete: completedKeys.length === TUTORIAL_STEPS.length,
  };
}

/** Bank newly satisfied steps into a done-id list (for the save). */
export function bankTutorialProgress(state, doneIds = []) {
  const progress = tutorialProgress(state, doneIds);
  return { doneIds: progress.completedKeys, progress };
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Draw the current checkride card; returns the height it used. */
export function drawTutorialCard(ctx, x, y, w, step, progress, options = {}) {
  if (!ctx || !step || w < 140) return 0;
  const ink = options.ink || '#2b2118';
  const accent = options.accent || '#177e7a';
  const pad = 14;
  ctx.save();
  ctx.font = '13px system-ui, sans-serif';
  const actionLines = wrapText(ctx, step.action, w - pad * 2);
  const hintLines = step.hint ? wrapText(ctx, step.hint, w - pad * 2) : [];
  const height = 58 + actionLines.length * 17 + hintLines.length * 15 + 22;
  ctx.fillStyle = options.paper || 'rgba(255,250,238,0.95)';
  ctx.fillRect(x, y, w, height);
  ctx.strokeStyle = 'rgba(43,33,24,0.25)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, height - 1);
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, 5, height);
  const done = progress ? progress.done : 0;
  const total = progress ? progress.total : TUTORIAL_STEPS.length;
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(`CHECKRIDE ${Math.min(done + 1, total)} / ${total}`, x + pad, y + 20);
  ctx.fillStyle = ink;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(step.title, x + pad, y + 42);
  ctx.font = '13px system-ui, sans-serif';
  actionLines.forEach((line, i) => ctx.fillText(line, x + pad, y + 64 + i * 17));
  ctx.font = 'italic 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(43,33,24,0.72)';
  const hintY = y + 68 + actionLines.length * 17;
  hintLines.forEach((line, i) => ctx.fillText(line, x + pad, hintY + i * 15));
  // Progress pips along the foot of the card.
  const pipY = y + height - 14;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < done ? accent : 'rgba(43,33,24,0.18)';
    ctx.beginPath();
    ctx.arc(x + pad + i * 16, pipY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return height;
}
