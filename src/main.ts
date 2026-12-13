import "./style.css";
import { mountOfflineExpansion } from "./expansion-offline.js";

let storage: Storage | undefined;
try {
  storage = window.localStorage;
} catch {
  /* Optional local persistence. */
}
mountOfflineExpansion(document.getElementById("app")!, storage);
