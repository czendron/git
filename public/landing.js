// Stops a double tap from asking for two cards.
const button = document.querySelector('.get button');
document.querySelector('.get').addEventListener('submit', () => {
  button.disabled = true;
});
window.addEventListener('pageshow', () => {
  button.disabled = false;
});
