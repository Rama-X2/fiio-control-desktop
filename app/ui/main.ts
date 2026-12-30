import { createApp } from 'vue';
import App from './App.vue';
import './style.css';

// Studio, Quick Control and the OSD share this renderer entry point.
function allowsTextSelection(target: EventTarget | null) {
  return target instanceof Element && getComputedStyle(target).userSelect === 'text';
}
document.addEventListener('selectstart', event => {
  if (!allowsTextSelection(event.target)) event.preventDefault();
}, true);
document.addEventListener('keydown', event => {
  if (event.ctrlKey && event.key.toLowerCase() === 'a' && !allowsTextSelection(event.target)) event.preventDefault();
});
document.addEventListener('dragstart', event => event.preventDefault(), true);

createApp(App).mount('#app');
