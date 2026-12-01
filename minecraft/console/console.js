"use strict";
const get = (id) => document.getElementById(id);
const form = get("console");
const world = get("world");
const input = get("command");
const output = get("output");
const statusLine = get("status");
const endpoint = "/api/minecraft/console";
const historyByWorld = {main: [], public: []};

function render() {
  output.textContent = historyByWorld[world.value].join("\n\n") || "Command output will appear here.";
  output.scrollTop = output.scrollHeight;
}
function deny(code) {
  form.hidden = true;
  get("signin").hidden = code !== 401;
  statusLine.textContent = code === 401 ? "Sign in to use the console." : "This account does not have console access.";
}
async function openConsole() {
  try {
    const response = await fetch(endpoint, {cache: "no-store"});
    if ([401, 403].includes(response.status)) return deny(response.status);
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (!Array.isArray(data.worlds)) throw new Error();
    statusLine.textContent = "";
    form.hidden = false;
    render();
  } catch {
    statusLine.textContent = "The console is unavailable. Reload to try again.";
  }
}
world.addEventListener("change", render);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const command = input.value.trim();
  if (!command || get("run").disabled) return;
  const target = world.value;
  get("run").disabled = world.disabled = input.disabled = true;
  statusLine.textContent = "Sending to " + world.selectedOptions[0].text + "…";
  let reply;
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({world: target, command})
    });
    if ([401, 403].includes(response.status)) return deny(response.status);
    const data = await response.json();
    reply = response.ok ? (data.output || "Command completed without output.") : data.error;
    if (response.ok) input.value = "";
  } catch {
    reply = "Connection lost. Check the world before retrying.";
  } finally {
    get("run").disabled = world.disabled = input.disabled = false;
  }
  historyByWorld[target].push("> " + command + "\n" + reply);
  if (historyByWorld[target].length > 50) historyByWorld[target].shift();
  statusLine.textContent = "";
  render();
  input.focus();
});
openConsole();
