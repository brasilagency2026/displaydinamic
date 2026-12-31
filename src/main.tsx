import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ClerkProvider, useAuth } from "@clerk/clerk-react";
import { ptBR } from "@clerk/localizations";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import App from "./App";
import "./styles.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);
const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as
  | string
  | undefined;

const clerkAppearance = {
  variables: {
    colorPrimary: "#e8590c",
    colorText: "#1a1b1e",
    colorTextSecondary: "#5c5f66",
    colorBackground: "#ffffff",
    colorInputBackground: "#ffffff",
    colorInputText: "#1a1b1e",
    borderRadius: "10px",
    fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  elements: {
    formButtonPrimary: {
      backgroundColor: "#e8590c",
      fontWeight: "700",
    },
    card: {
      border: "1px solid #e4e6eb",
      borderRadius: "16px",
      boxShadow: "0 10px 24px rgba(0,0,0,.08)",
    },
    footerActionLink: {
      color: "#e8590c",
    },
  },
};

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {clerkPublishableKey ? (
      <ClerkProvider
        publishableKey={clerkPublishableKey}
        afterSignOutUrl="/"
        localization={ptBR}
        appearance={clerkAppearance}
      >
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ConvexProviderWithClerk>
      </ClerkProvider>
    ) : (
      <ConvexProvider client={convex}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ConvexProvider>
    )}
  </React.StrictMode>,
);
