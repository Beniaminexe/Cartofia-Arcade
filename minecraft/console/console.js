"use strict";
const get = (id) => document.getElementById(id);
const form = get("console");
const world = get("world");
const input = get("command");
const output = get("output");
const statusLine = get("status");
const endpoint = "/api/minecraft/console";
const historyByWorld = {main: [], public: []};

const chosen = () => form.elements.world.value;
const label = (value) => value === "public" ? "Public" : "Main";

/* What was typed and what came back, as text only. */
function render() {
  const entries = historyByWorld[chosen()].map(({command, reply, bad}) => {
    const line = document.createElement("p"), typed = document.createElement("b"), answer = document.createElement("span");
    typed.textContent = "> " + command;
    answer.textContent = reply;
    answer.className = bad ? "bad" : "";
    line.append(typed, answer);
    return line;
  });
  if (!entries.length) {
    const line = document.createElement("p");
    line.className = "none";
    line.textContent = "What " + label(chosen()) + " answers shows up here.";
    entries.push(line);
  }
  output.replaceChildren(...entries);
  output.scrollTop = output.scrollHeight;
}
function deny(code) {
  form.hidden = true;
  get("signin").hidden = code !== 401;
  statusLine.textContent = code === 401 ? "Sign in to use the console." : "This account does not have console access.";
}
async function openConsole() {
  get("again").hidden = true;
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
    statusLine.textContent = "The console isn’t answering. Try again in a minute.";
    get("again").hidden = false;
  }
}
world.addEventListener("change", render);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const command = input.value.trim();
  if (!command || get("run").disabled) return;
  const target = chosen();
  get("run").disabled = world.disabled = input.disabled = true;
  statusLine.textContent = "Sending to " + label(target) + ".";
  let reply, bad = false;
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({world: target, command})
    });
    if ([401, 403].includes(response.status)) return deny(response.status);
    const data = await response.json();
    reply = response.ok ? (data.output || "Command completed without output.") : (data.error || "The world didn’t say why it failed.");
    bad = !response.ok;
    if (response.ok) input.value = "";
  } catch {
    reply = "Connection lost. Check the world before retrying.";
    bad = true;
  } finally {
    get("run").disabled = world.disabled = input.disabled = false;
  }
  historyByWorld[target].push({command, reply, bad});
  if (historyByWorld[target].length > 50) historyByWorld[target].shift();
  statusLine.textContent = "";
  render();
  input.focus();
});
get("again").addEventListener("click", openConsole);
openConsole();
