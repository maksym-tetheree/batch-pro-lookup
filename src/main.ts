import "primeicons/primeicons.css";
import "./styles.css";
import "./widget";

const version = document.getElementById("app-version");
if (version) version.textContent = `v ${__APP_VERSION__}`;
