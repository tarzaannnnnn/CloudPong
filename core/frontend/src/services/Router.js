import routes from "./routes.js";

const loadingOverlay = document.createElement("div");
loadingOverlay.className = "global-loading-overlay";
loadingOverlay.innerHTML = `<div class="spinner"></div>`;
document.body.appendChild(loadingOverlay);

const loadingStyles = document.createElement("style");
loadingStyles.textContent = `
  .global-loading-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); display: none; justify-content: center; align-items: center; z-index: 9999; }
  .global-loading-overlay.active { display: flex; }
  .spinner { width: 50px; height: 50px; border: 5px solid #1e90ff; border-top: 5px solid #fff; border-radius: 50%; animation: spin 1s linear infinite; }
  @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
`;
document.head.appendChild(loadingStyles);

function showLoading(show) {
  loadingOverlay.classList.toggle("active", show);
}

function navigateTo(url) {
  showLoading(true);
  history.pushState(null, null, url);
  setTimeout(() => routerCore(), 300); // Simulate load time
}

const routerCore = async () => {
  const potentialMatches = routes.map(route => {
    const routeParts = route.path.split('/').filter(Boolean);
    const pathParts = location.pathname.split('/').filter(Boolean);
    const params = {};
    if (routeParts.length !== pathParts.length) return { route, isMatch: false };
    const isMatch = routeParts.every((part, i) => part.startsWith(':') ? (params[part.slice(1)] = pathParts[i], true) : part === pathParts[i]);
    return { route, isMatch, params: isMatch ? params : {} };
  });

  let match = potentialMatches.find(m => m.isMatch) || {
    route: { path: "/404", view: async () => /*html*/`<router-link to="/" kind="route">GO HOME</router-link>` },
    params: {},
  };

  const view = await match.route.view(match.params);
  document.querySelector("#app").innerHTML = view;
  setTimeout(() => showLoading(false), 300); // Ensure loading stays for a bit
};

const Router = {
  init: () => {
    window.addEventListener("stateChanged", (e) => navigateTo(e.detail.value));
    window.addEventListener("popstate", () => routerCore());
    routerCore();
  },
};

export default Router;
