import API from './services/API.js';
import Router from './services/Router.js';
import State from './services/State.js';

window.app = {
  state: State,
  Router,
  API,
};

window.addEventListener('DOMContentLoaded', () => {
  Router.init();
});
