// Choices that belong to this browser only, such as the theme. Private windows may refuse storage: then they last until you close the page.
const memory = {};
export function getLocal(key, fallback) { try { return localStorage.getItem(`fd-${key}`) ?? memory[key] ?? fallback; } catch { return memory[key] ?? fallback; } }
export function setLocal(key, value) { memory[key] = value; try { localStorage.setItem(`fd-${key}`, value); } catch { /* kept in memory */ } }
