import { format } from "./label";
fetch("../config/scene.json").then(r => r.json()).then(data => {
  document.querySelector("h1").textContent = format(data.name);
});
