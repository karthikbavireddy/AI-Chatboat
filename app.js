import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatGroq } from "@langchain/groq";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { createClient } from "@supabase/supabase-js";

// Supported models per provider
const PROVIDER_MODELS = {
  gemini: [
    { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro" }
  ],
  openai: [
    { value: "gpt-4o", label: "GPT-4o" },
    { value: "gpt-4o-mini", label: "GPT-4o Mini" },
    { value: "o1-mini", label: "o1-Mini" }
  ],
  anthropic: [
    { value: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
    { value: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" }
  ],
  groq: [
    { value: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Groq)" },
    { value: "mixtral-8x7b-32768", label: "Mixtral 8x7B (Groq)" },
    { value: "gemma2-9b-it", label: "Gemma 2 9B (Groq)" }
  ]
};

// Default Configurations
const DEFAULTS = {
  provider: "gemini",
  apiKey: "", // Left blank for safety, populated by user in UI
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
  provider: "gemini",
  apiKey: "",
  model: "",
  systemInstruction: "",
  messages: []
};

// DOM Elements
const providerSelect = document.getElementById("provider-select");
const modelSelect = document.getElementById("model-select");
const apiKeyInput = document.getElementById("api-key-input");
const toggleKeyVisibilityBtn = document.getElementById("toggle-key-visibility");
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

// Supabase Client Initialization
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let supabase = null;
if (supabaseUrl && supabaseAnonKey) {
  supabase = createClient(supabaseUrl, supabaseAnonKey);
} else {
  console.warn("Supabase credentials missing. Fallback to mock session.");
}

// Auth State
let currentUser = null;
let currentAuthTab = "email"; // "email" or "phone"
let emailFormMode = "login";  // "login" or "register"
let phoneForOtp = "";

// Auth DOM Elements
const authContainer = document.getElementById("auth-container");
const appContainer = document.getElementById("app-container");
const googleSigninBtn = document.getElementById("google-signin-btn");
const tabEmailBtn = document.getElementById("tab-email");
const tabPhoneBtn = document.getElementById("tab-phone");

// Email Auth Form Elements
const emailAuthForm = document.getElementById("email-auth-form");
const toggleRegisterModeBtn = document.getElementById("toggle-register-mode");
const nameGroup = document.getElementById("name-group");
const emailSubmitBtn = document.getElementById("email-submit-btn");

// Phone Auth Form Elements
const phoneAuthForm = document.getElementById("phone-auth-form");
const phoneSendOtpBtn = document.getElementById("phone-send-otp-btn");

const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const userNameDisplay = document.getElementById("user-name-display");
const userAvatarDisplay = document.getElementById("user-avatar");
const logoutBtn = document.getElementById("logout-btn");

// Auth Functions
function initAuth() {
  if (!supabase) {
    showNotification("Supabase credentials missing! Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env file to enable Google/Phone logins.", "danger");
    // Fallback: auto login local developer
    currentUser = { name: "Local Dev User", email: "dev@local.host" };
    showChatApp();
    return;
  }

  // Check initial session
  supabase.auth.getSession().then(({ data: { session } }) => {
    if (session) {
      currentUser = {
        name: session.user.user_metadata.full_name || session.user.email || session.user.phone || "User",
        email: session.user.email || session.user.phone || "user@supabase"
      };
      showChatApp();
    } else {
      showAuthScreen();
    }
  });

  // Listen to auth changes
  supabase.auth.onAuthStateChange((event, session) => {
    if (session) {
      currentUser = {
        name: session.user.user_metadata.full_name || session.user.email || session.user.phone || "User",
        email: session.user.email || session.user.phone || "user@supabase"
      };
      showChatApp();
    } else {
      currentUser = null;
      showAuthScreen();
    }
  });

  // Event Listeners
  tabEmailBtn.addEventListener("click", () => switchAuthTab("email"));
  tabPhoneBtn.addEventListener("click", () => switchAuthTab("phone"));
  toggleRegisterModeBtn.addEventListener("click", toggleEmailFormMode);
  emailAuthForm.addEventListener("submit", handleEmailAuthSubmit);
  phoneAuthForm.addEventListener("submit", handlePhoneVerifyOtp);
  phoneSendOtpBtn.addEventListener("click", handlePhoneSendOtp);
  googleSigninBtn.addEventListener("click", handleGoogleSignIn);
  logoutBtn.addEventListener("click", handleLogout);
}

function showChatApp() {
  authContainer.classList.add("hidden");
  appContainer.classList.remove("hidden");
  
  userNameDisplay.innerText = currentUser.name;
  userAvatarDisplay.innerText = currentUser.name.charAt(0).toUpperCase();

  messagesContainer.innerHTML = "";
  loadChatHistory();
  
  if (state.messages.length === 0) {
    addBotMessage(`Hello ${currentUser.name}! I am your multi-model AI assistant powered by LangChain. Select your provider in the settings panel to get started!`);
  } else {
    scrollToBottom();
  }
}

function showAuthScreen() {
  authContainer.classList.remove("hidden");
  appContainer.classList.add("hidden");
}

function switchAuthTab(tab) {
  currentAuthTab = tab;
  if (tab === "email") {
    tabEmailBtn.classList.add("active");
    tabPhoneBtn.classList.remove("active");
    emailAuthForm.style.display = "flex";
    phoneAuthForm.style.display = "none";
    authTitle.innerText = emailFormMode === "login" ? "Welcome Back" : "Create Account";
    authSubtitle.innerText = emailFormMode === "login" ? "Sign in to access your AI Assistant" : "Register to start chatting with AI";
  } else {
    tabPhoneBtn.classList.add("active");
    tabEmailBtn.classList.remove("active");
    emailAuthForm.style.display = "none";
    phoneAuthForm.style.display = "flex";
    authTitle.innerText = "Phone Verification";
    authSubtitle.innerText = "Sign in using SMS One-Time Password";
  }
}

function toggleEmailFormMode() {
  if (emailFormMode === "login") {
    emailFormMode = "register";
    toggleRegisterModeBtn.innerText = "Sign In";
    document.getElementById("form-mode-text").innerText = "Already have an account?";
    authTitle.innerText = "Create Account";
    authSubtitle.innerText = "Register to start chatting with AI";
    emailSubmitBtn.innerText = "Sign Up";
    nameGroup.style.display = "block";
    document.getElementById("auth-name").setAttribute("required", "required");
  } else {
    emailFormMode = "login";
    toggleRegisterModeBtn.innerText = "Sign Up";
    document.getElementById("form-mode-text").innerText = "Don't have an account?";
    authTitle.innerText = "Welcome Back";
    authSubtitle.innerText = "Sign in to access your AI Assistant";
    emailSubmitBtn.innerText = "Sign In";
    nameGroup.style.display = "none";
    document.getElementById("auth-name").removeAttribute("required");
  }
  emailAuthForm.reset();
}

async function handleEmailAuthSubmit(e) {
  e.preventDefault();
  if (!supabase) return;

  const email = document.getElementById("auth-email").value.trim().toLowerCase();
  const password = document.getElementById("auth-password").value;

  if (emailFormMode === "login") {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      showNotification(error.message, "danger");
    } else {
      showNotification("Logged in successfully!");
    }
  } else {
    const name = document.getElementById("auth-name").value.trim();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    });
    if (error) {
      showNotification(error.message, "danger");
    } else {
      showNotification("Registration successful! Check your email for confirmation link.");
    }
  }
}

async function handleGoogleSignIn() {
  if (!supabase) {
    showNotification("Supabase configurations not loaded yet.", "danger");
    return;
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin
    }
  });
  if (error) {
    showNotification(error.message, "danger");
  }
}

async function handlePhoneSendOtp() {
  if (!supabase) return;
  const phone = document.getElementById("auth-phone").value.trim();
  if (!phone) {
    showNotification("Please enter your phone number.", "danger");
    return;
  }

  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) {
    showNotification(error.message, "danger");
  } else {
    phoneForOtp = phone;
    showNotification("OTP sent successfully to your phone!");
    document.getElementById("otp-group").style.display = "block";
    document.getElementById("auth-otp").setAttribute("required", "required");
    phoneSendOtpBtn.style.display = "none";
    document.getElementById("phone-verify-otp-btn").style.display = "block";
  }
}

async function handlePhoneVerifyOtp(e) {
  e.preventDefault();
  if (!supabase) return;

  const otp = document.getElementById("auth-otp").value.trim();
  if (!otp) {
    showNotification("Please enter the verification code.", "danger");
    return;
  }

  const { error } = await supabase.auth.verifyOtp({
    phone: phoneForOtp,
    token: otp,
    type: 'sms'
  });

  if (error) {
    showNotification(error.message, "danger");
  } else {
    showNotification("Phone verification successful!");
  }
}

async function handleLogout() {
  if (confirm("Are you sure you want to sign out?")) {
    if (supabase) {
      await supabase.auth.signOut();
    } else {
      currentUser = null;
      showAuthScreen();
    }
    showNotification("Logged out successfully");
  }
}

// Initialize Application
window.addEventListener("DOMContentLoaded", () => {
  initAuth();
  loadSettings();
  renderChips();
  updateApiStatus();
});

// Update Model Dropdown options when Provider changes
function populateModelDropdown(provider) {
  modelSelect.innerHTML = "";
  const models = PROVIDER_MODELS[provider] || [];
  models.forEach(model => {
    const opt = document.createElement("option");
    opt.value = model.value;
    opt.innerText = model.label;
    modelSelect.appendChild(opt);
  });
}

// Load Settings from LocalStorage
function loadSettings() {
  state.provider = localStorage.getItem("langchain_provider") || DEFAULTS.provider;
  providerSelect.value = state.provider;

  populateModelDropdown(state.provider);

  state.model = localStorage.getItem(`langchain_${state.provider}_model`) || PROVIDER_MODELS[state.provider][0].value;
  modelSelect.value = state.model;

  state.apiKey = localStorage.getItem(`langchain_${state.provider}_api_key`) || "";
  apiKeyInput.value = state.apiKey;

  state.systemInstruction = localStorage.getItem("langchain_system_instruction") || DEFAULTS.systemInstruction;
  systemInstructionTextarea.value = state.systemInstruction;
}

// Handle Provider Change dynamically
providerSelect.addEventListener("change", () => {
  const selectedProvider = providerSelect.value;
  state.provider = selectedProvider;
  
  populateModelDropdown(selectedProvider);
  
  state.model = localStorage.getItem(`langchain_${selectedProvider}_model`) || PROVIDER_MODELS[selectedProvider][0].value;
  modelSelect.value = state.model;

  state.apiKey = localStorage.getItem(`langchain_${selectedProvider}_api_key`) || "";
  apiKeyInput.value = state.apiKey;
  
  updateApiStatus();
});

// Load Chat History from LocalStorage
function loadChatHistory() {
  state.messages = [];
  const historyKey = `langchain_chat_history_${currentUser ? currentUser.email : "guest"}`;
  const history = localStorage.getItem(historyKey);
  if (history) {
    state.messages = JSON.parse(history);
    state.messages.forEach(msg => {
      renderMessage(msg.text, msg.sender);
    });
  }
}

// Save Settings to LocalStorage
function saveSettings() {
  state.provider = providerSelect.value;
  state.model = modelSelect.value;
  state.apiKey = apiKeyInput.value.trim();
  state.systemInstruction = systemInstructionTextarea.value.trim();
  
  localStorage.setItem("langchain_provider", state.provider);
  localStorage.setItem(`langchain_${state.provider}_model`, state.model);
  localStorage.setItem(`langchain_${state.provider}_api_key`, state.apiKey);
  localStorage.setItem("langchain_system_instruction", state.systemInstruction);
  
  updateApiStatus();
  showNotification("Configuration saved successfully!");
}

// Reset Settings to Default
resetSettingsBtn.addEventListener("click", () => {
  if (confirm("Are you sure you want to reset settings to defaults?")) {
    providerSelect.value = DEFAULTS.provider;
    state.provider = DEFAULTS.provider;
    
    populateModelDropdown(DEFAULTS.provider);
    
    modelSelect.value = DEFAULTS.model;
    apiKeyInput.value = "";
    systemInstructionTextarea.value = DEFAULTS.systemInstruction;
    
    localStorage.removeItem("langchain_provider");
    Object.keys(PROVIDER_MODELS).forEach(p => {
      localStorage.removeItem(`langchain_${p}_model`);
      localStorage.removeItem(`langchain_${p}_api_key`);
    });
    localStorage.removeItem("langchain_system_instruction");
    
    saveSettings();
  }
});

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

clearChatBtn.addEventListener("click", () => {
  if (confirm("Are you sure you want to clear chat history?")) {
    state.messages = [];
    const historyKey = `langchain_chat_history_${currentUser ? currentUser.email : "guest"}`;
    localStorage.removeItem(historyKey);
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

// Initialize swappable LangChain model based on state
function createLangChainModel() {
  const options = {
    modelName: state.model,
    apiKey: state.apiKey,
    temperature: 0.7,
  };

  switch (state.provider) {
    case "gemini":
      return new ChatGoogleGenerativeAI(options);
    case "openai":
      return new ChatOpenAI(options);
    case "anthropic":
      return new ChatAnthropic(options);
    case "groq":
      return new ChatGroq(options);
    default:
      throw new Error(`Unsupported provider: ${state.provider}`);
  }
}

// Send Message Flow using LangChain
async function handleSendMessage(text) {
  if (!state.apiKey) {
    showNotification("Please configure your API key for this provider first!", "danger");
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
    // 1. Initialize swappable model
    const model = createLangChainModel();

    // 2. Build conversation prompt template including full chat history
    const messageHistory = [
      ["system", state.systemInstruction]
    ];
    state.messages.forEach(msg => {
      messageHistory.push([
        msg.sender === "user" ? "user" : "assistant",
        msg.text
      ]);
    });

    const prompt = ChatPromptTemplate.fromMessages(messageHistory);

    // 3. Create the LangChain pipeline (Prompt -> Model -> String Output Parser)
    const chain = prompt.pipe(model).pipe(new StringOutputParser());

    // 4. Run the chain
    const botText = await chain.invoke({});
    
    removeTypingIndicator(typingIndicator);
    addBotMessage(botText);
  } catch (error) {
    removeTypingIndicator(typingIndicator);
    console.error("LangChain Invocation Error:", error);
    renderMessage(`Error: ${error.message || error}. Please check your API key and connection.`, "bot error-message");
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
  const historyKey = `langchain_chat_history_${currentUser ? currentUser.email : "guest"}`;
  localStorage.setItem(historyKey, JSON.stringify(state.messages));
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
