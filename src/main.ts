import "primeicons/primeicons.css";
import "./styles.css";
import "./zoho/boot";
import "./widget";
import { readWidgetUserId } from "./zoho/widget-user";

const version = document.getElementById("app-version");
if (version) version.textContent = `v ${__APP_VERSION__}`;

const userId = readWidgetUserId();
if (userId) document.documentElement.dataset.crmUserId = userId;
