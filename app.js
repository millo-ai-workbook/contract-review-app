// Test URL: n8n only accepts it while the workflow is listening for a test event.
// For everyday use, activate the workflow and change "/webhook-test/" to "/webhook/".
const WEBHOOK_URL = "https://millo326.app.n8n.cloud/webhook-test/7f19e339-c7bb-4fb1-a8b1-5eec17b5e54b";
const REPLY_TIMEOUT_MS = 120000;

const fileInput = document.getElementById("file-input");
const dropzone = document.getElementById("dropzone");
const viewer = document.getElementById("viewer");
const fileActions = document.getElementById("file-actions");
const fileName = document.getElementById("file-name");
const openLink = document.getElementById("open-link");
const replaceButton = document.getElementById("replace-button");
const uploadError = document.getElementById("upload-error");

const messages = document.getElementById("messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const sendButton = document.getElementById("send-button");

// ---- Contract upload ----

let pdfUrl = null;
let contractFile = null;
let waiting = false;

async function showContract(file) {
  if (!file) return;

  // Every PDF has this marker near the start, whatever the file is named.
  const header = await file.slice(0, 1024).text();
  if (!header.includes("%PDF-")) {
    uploadError.textContent = `"${file.name}" is not a PDF. Please choose a PDF file.`;
    uploadError.hidden = false;
    return;
  }

  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  // The file is only sent to the webhook when a question is sent.
  contractFile = file;
  pdfUrl = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));

  // Start with thumbnails closed and the page fitted to the panel width.
  viewer.src = `${pdfUrl}#navpanes=0&view=FitH`;
  openLink.href = pdfUrl;
  fileName.textContent = file.name;
  fileName.title = file.name;

  uploadError.hidden = true;
  dropzone.hidden = true;
  viewer.hidden = false;
  fileActions.hidden = false;
  updateSendButton();

  const emptyText = document.querySelector("#empty-chat p");
  if (emptyText) emptyText.textContent = "Your contract is open. Type a question below.";
}

fileInput.addEventListener("change", () => {
  showContract(fileInput.files[0]);
  fileInput.value = ""; // lets the same file be picked again
});

replaceButton.addEventListener("click", () => fileInput.click());

dropzone.addEventListener("dragover", () => dropzone.classList.add("dragging"));
dropzone.addEventListener("dragleave", (event) => {
  if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove("dragging");
});

// Handle drops anywhere on the page, so a missed drop does not
// make the browser leave the app and open the file.
window.addEventListener("dragover", (event) => event.preventDefault());
window.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("dragging");
  showContract(event.dataTransfer.files[0]);
});

// ---- Chat ----

function addElement(parent, tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text; // never innerHTML: replies are untrusted
  parent.appendChild(element);
  return element;
}

function addMessage(text, sender) {
  document.getElementById("empty-chat")?.remove();
  const message = addElement(messages, "p", `message ${sender}`, text);
  messages.scrollTop = messages.scrollHeight;
  return message;
}

// An assistant turn: label, answer, then citations and reasoning when there are any.
function addReply({ response, citation, reasoning }) {
  const label = addElement(messages, "div", "sender", "Assistant");
  const reply = addElement(messages, "div", "message assistant");
  addElement(reply, "p", "answer", response);

  if (citation.length) {
    const section = addElement(reply, "div", "detail");
    addElement(section, "h3", "", "Citations");
    const list = addElement(section, "ul", "citations");
    citation.forEach((item) => addElement(list, "li", "", item));
  }
  if (reasoning) {
    const section = addElement(reply, "div", "detail");
    addElement(section, "h3", "", "Reasoning");
    addElement(section, "p", "", reasoning);
  }

  // Show the start of a long reply rather than its end.
  messages.scrollTop += label.getBoundingClientRect().top - messages.getBoundingClientRect().top - 12;
}

// Sends the contract and the question, and returns the checked reply.
async function askWebhook(file, question) {
  const body = new FormData(); // the browser sets the multipart Content-Type itself
  body.append("data", file, file.name);
  body.append("message", question);

  let result;
  try {
    result = await fetch(WEBHOOK_URL, { method: "POST", body, signal: AbortSignal.timeout(REPLY_TIMEOUT_MS) });
  } catch (error) {
    if (error.name === "TimeoutError") throw new Error("The webhook took too long to reply.");
    throw new Error("Could not reach the webhook. In n8n, click \"Execute workflow\", then send again (a test URL works for one message per click). If it still fails, check your connection and the Webhook node's allowed origins (CORS).");
  }

  if (result.status === 404) {
    throw new Error("The webhook isn't listening. In n8n, start listening for a test event, then send again.");
  }
  if (!result.ok) throw new Error(`The webhook returned an error (HTTP ${result.status}).`);

  const data = await result.json().catch(() => null);
  const valid =
    typeof data?.response === "string" &&
    Array.isArray(data.citation) &&
    data.citation.every((item) => typeof item === "string") &&
    typeof data.reasoning === "string";
  if (!valid) throw new Error("The webhook replied, but not with the expected response, citation and reasoning fields.");
  return data;
}

// Send needs both a contract and a question, one request at a time.
function updateSendButton() {
  sendButton.disabled = waiting || !contractFile || !chatInput.value.trim();
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const question = chatInput.value.trim();
  if (waiting || !question) return;
  if (!contractFile) {
    addMessage("Upload a contract before sending a question.", "notice");
    return;
  }

  waiting = true;
  chatInput.value = "";
  updateSendButton();
  addMessage(question, "user");
  const pending = addMessage("Waiting for a reply…", "pending");

  try {
    const reply = await askWebhook(contractFile, question);
    pending.remove();
    addReply(reply);
  } catch (error) {
    pending.remove();
    addMessage(error.message, "notice");
    if (!chatInput.value) chatInput.value = question; // ready to send again
  }

  waiting = false;
  updateSendButton();
  chatInput.focus();
});

chatInput.addEventListener("input", updateSendButton);

// Enter sends; Shift+Enter adds a new line.
chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});
