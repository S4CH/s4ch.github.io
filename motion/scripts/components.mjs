// The parts of an exported sheet. Each returns HTML that motion/export.css lays out for every
// format, so a new clip is a list of these. Type, colour and the 1:1:2:4 rule come from the
// site's own stylesheet.
export const wordmark = () => '<p class="wordmark">Cy<i></i>Fun</p>';
export const title = (text) => `<h1>${text}</h1>`;
// Any figure from the site. Its scene draws annotations, data points and steps.
export const stage = (scene, html) => `<div class="stage stage-${scene} fig-${scene}">${html}</div>`;
// One line per step, for figures that don't write their own.
export const voice = () => '<p class="voice"></p>';
// Progress along the rule.
export const clock = () => '<div class="clock rule"></div>';
export const foot = (source, path) => `<p class="foot"><span>${source}</span><span>${path}</span></p>`;
export const closing = (text, path) => `<div class="closing"><b>${text}</b><span>${path}</span></div>`;
