/** Two players on one device: does the board turn to the player whose move it is? (requirement doc) */
const KEY = 'cota.rotate';

export function rotates(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function setRotates(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage unavailable */
  }
}
