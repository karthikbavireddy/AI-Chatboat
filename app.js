// Default Configurations
const DEFAULTS = {
  apiKey: "GEMINI_API_KEY", // Pre-populated with your verified working API key
  model: "gemini-2.5-flash",
  systemInstruction: "You are a helpful, witty, and friendly AI assistant. Answer the user's questions clearly, concisely, and professionally.",
  suggestedQueries: [
    "Hello! What can you do?",
    "Tell me a short coding joke",
    "Explain quantum computing simply",
    "Suggest a simple 3-day travel itinerary"
  ]
};

// Application State
let state = {
  apiKey: "",
  model: "",
  systemInstruction: "",
  messages: []
};

// DOM Elements
const apiKeyInput = document.getElementById("api-key-input");
const toggleKeyVisibilityBtn = document.getElementById("toggle-key-visibility");
const modelSelect = document.getElementById("model-select");
const systemInstructionTextarea = document.getElementById("system-instruction");
const resetSettingsBtn = document.getElementById("reset-settings-btn");
const saveSettingsBtn = document.getElementById("save-settings-btn");
const apiStatusDot = document.getElementById("api-status-dot");
const apiStatusText = document.getElementById("api-status-text");

const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");
const messagesContainer = document.getElementById("messages-container");
const chipsContainer = document.getElementById("chips-container");
const clearChatBtn = document.getElementById("clear-chat-btn");

// Initialize Application
window.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  loadChatHistory();
  renderChips();
  updateApiStatus();
  scrollToBottom();

  if (state.messages.length === 0) {
    addBotMessage("Hello! I am your standalone AI assistant. I am ready to help you with anything. What's on your mind today?");
  }
});

// Load Settings from LocalStorage
function loadSettings() {
  state.apiKey = localStorage.getItem("gemini_api_key") || DEFAULTS.apiKey;
  state.model = localStorage.getItem("gemini_model") || DEFAULTS.model;
  state.systemInstruction = localStorage.getItem("gemini_system_instruction") || DEFAULTS.systemInstruction;

  apiKeyInput.value = state.apiKey;
  modelSelect.value = state.model;
  systemInstructionTextarea.value = state.systemInstruction;
}

// Load Chat History from LocalStorage
function loadChatHistory() {
  const history = localStorage.getItem("gemini_chat_history");
  if (history) {
    state.messages = JSON.parse(history);
    state.messages.forEach(msg => {
      renderMessage(msg.text, msg.sender);
    });
  }
}

// Save Settings to LocalStorage
function saveSettings() {
  state.apiKey = apiKeyInput.value.trim();
  state.model = modelSelect.value;
  state.systemInstruction = systemInstructionTextarea.value.trim();

  localStorage.setItem("gemini_api_key", state.apiKey);
  localStorage.setItem("gemini_model", state.model);
  localStorage.setItem("gemini_system_instruction", state.systemInstruction);

  updateApiStatus();
  showNotification("Configuration saved successfully!");
}

// Reset Settings to Default
function resetSettings() {
  if (confirm("Are you sure you want to reset settings to defaults?")) {
    apiKeyInput.value = DEFAULTS.apiKey;
    modelSelect.value = DEFAULTS.model;
    systemInstructionTextarea.value = DEFAULTS.systemInstruction;
    saveSettings();
  }
}

// Update API Connection Status Indicator
function updateApiStatus() {
  if (state.apiKey) {
    apiStatusDot.className = "status-dot online";
    apiStatusText.innerText = "Key Configured";
    sendBtn.disabled = false;
  } else {
    apiStatusDot.className = "status-dot offline";
    apiStatusText.innerText = "Key Required";
    sendBtn.disabled = true;
  }
}

// Render Suggestions Chips
function renderChips() {
  chipsContainer.innerHTML = "";
  DEFAULTS.suggestedQueries.forEach(query => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.innerText = query;
    chip.type = "button";
    chip.addEventListener("click", () => {
      chatInput.value = query;
      handleSendMessage(query);
    });
    chipsContainer.appendChild(chip);
  });
}

// Handle Key Visibility Toggling
toggleKeyVisibilityBtn.addEventListener("click", () => {
  const type = apiKeyInput.type === "password" ? "text" : "password";
  apiKeyInput.type = type;

  const icon = toggleKeyVisibilityBtn.querySelector("svg");
  if (type === "text") {
    icon.innerHTML = `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>`;
  } else {
    icon.innerHTML = `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
  }
});

// Event Listeners
saveSettingsBtn.addEventListener("click", saveSettings);
resetSettingsBtn.addEventListener("click", resetSettings);

clearChatBtn.addEventListener("click", () => {
  if (confirm("Are you sure you want to clear chat history?")) {
    state.messages = [];
    localStorage.removeItem("gemini_chat_history");
    messagesContainer.innerHTML = "";
    addBotMessage("Chat history cleared. How can I help you now?");
  }
});

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;

  handleSendMessage(text);
});

// Send Message Flow
async function handleSendMessage(text) {
  if (!state.apiKey) {
    showNotification("Please set a Gemini API key first!", "danger");
    return;
  }

  // Render user bubble
  renderMessage(text, "user");
  state.messages.push({ sender: "user", text });
  saveChatHistory();

  chatInput.value = "";
  scrollToBottom();

  // Render Typing Indicator
  const typingIndicator = showTypingIndicator();

  try {
    // Compile history for Gemini API
    const apiHistory = state.messages.map(msg => ({
      role: msg.sender === "user" ? "user" : "model",
      parts: [{ text: msg.text }]
    }));

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${state.model}:generateContent?key=${state.apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: apiHistory,
          systemInstruction: {
            parts: [{ text: state.systemInstruction }]
          }
        })
      }
    );

    removeTypingIndicator(typingIndicator);

    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error?.message || "API request failed");
    }

    const data = await response.json();
    const botText = data.candidates?.[0]?.content?.parts?.[0]?.text || "I apologize, but I could not formulate a response.";

    addBotMessage(botText);
  } catch (error) {
    removeTypingIndicator(typingIndicator);
    console.error("Gemini API Error:", error);
    renderMessage(`Error: ${error.message}. Please check your API key and network connection.`, "bot error-message");
  }
}

// Add Bot Message helper
function addBotMessage(text) {
  renderMessage(text, "bot");
  state.messages.push({ sender: "bot", text });
  saveChatHistory();
  scrollToBottom();
}

// Render message bubble in DOM
function renderMessage(text, sender) {
  const messageDiv = document.createElement("div");
  messageDiv.className = `message ${sender}`;

  const bubbleDiv = document.createElement("div");
  bubbleDiv.className = "bubble";
  bubbleDiv.innerText = text;

  const timestampDiv = document.createElement("div");
  timestampDiv.className = "timestamp";
  const now = new Date();
  timestampDiv.innerText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  messageDiv.appendChild(bubbleDiv);
  messageDiv.appendChild(timestampDiv);
  messagesContainer.appendChild(messageDiv);
}

// Typing Indicator Helpers
function showTypingIndicator() {
  const messageDiv = document.createElement("div");
  messageDiv.className = "message bot typing-indicator";

  const bubbleDiv = document.createElement("div");
  bubbleDiv.className = "bubble typing-bubble";
  bubbleDiv.innerHTML = `
    <span class="typing-dot"></span>
    <span class="typing-dot"></span>
    <span class="typing-dot"></span>
  `;

  messageDiv.appendChild(bubbleDiv);
  messagesContainer.appendChild(messageDiv);
  scrollToBottom();
  return messageDiv;
}

function removeTypingIndicator(indicatorElement) {
  if (indicatorElement && indicatorElement.parentNode) {
    indicatorElement.parentNode.removeChild(indicatorElement);
  }
}

// Save Chat History to LocalStorage
function saveChatHistory() {
  localStorage.setItem("gemini_chat_history", JSON.stringify(state.messages));
}

// Scroll to bottom of chat
function scrollToBottom() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Simple Notification Toast
function showNotification(text, type = "success") {
  const toast = document.createElement("div");
  toast.style.position = "fixed";
  toast.style.bottom = "20px";
  toast.style.left = "50%";
  toast.style.transform = "translateX(-50%)";
  toast.style.background = type === "success" ? "rgba(16, 185, 129, 0.9)" : "rgba(239, 68, 108, 0.9)";
  toast.style.color = "#fff";
  toast.style.padding = "10px 20px";
  toast.style.borderRadius = "8px";
  toast.style.fontSize = "0.85rem";
  toast.style.fontWeight = "600";
  toast.style.zIndex = "9999";
  toast.style.backdropFilter = "blur(4px)";
  toast.style.boxShadow = "0 10px 20px rgba(0,0,0,0.3)";
  toast.style.transition = "opacity 0.3s ease";
  toast.innerText = text;

  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => {
      document.body.removeChild(toast);
    }, 300);
  }, 2500);
}
