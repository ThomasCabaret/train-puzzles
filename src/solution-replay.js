import { t } from './i18n.js';

function pause(milliseconds, active) {
  return new Promise(resolve => {
    const until = performance.now() + milliseconds;
    const tick = () => {
      if (!active()) resolve(false);
      else if (performance.now() >= until) resolve(true);
      else setTimeout(tick, 40);
    };
    tick();
  });
}

export async function playSolutionSteps(steps, { active, speed, show, move, emphasize, couple }) {
  for (const [index, step] of steps.entries()) {
    if (!active()) return false;
    show(step, index);
    if (step.type === 'move') {
      if (!await move(step.choice)) {
        if (active()) throw Error(t('Déplacement de démonstration interrompu.'));
        return false;
      }
    } else {
      emphasize(step.action);
      if (!await pause(550 / speed(), active)) return false;
      couple(step.action);
    }
    if (!await pause(350 / speed(), active)) return false;
  }
  return true;
}
