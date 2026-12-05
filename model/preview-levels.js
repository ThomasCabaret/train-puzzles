import { formationLevels } from './formation-levels.js';
import { yardPreview } from './yard-preview.js';
import { generalPreviews } from './general-previews.js';

const levels = { ...formationLevels, [yardPreview.id]: yardPreview, ...generalPreviews };
const promotedIds = ['tri-quatre-wagons', 'echange-sur-un-y', 'echange-voie-centrale', 'losange-rebroussements'];
export const promotedLevels = Object.fromEntries(promotedIds.map(id => [id, levels[id]]));
export const previewLevels = Object.fromEntries(Object.entries(levels).filter(([id]) => !Object.hasOwn(promotedLevels, id)));
