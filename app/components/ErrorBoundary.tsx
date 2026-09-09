"use client";

import React from "react";

type Props = {
  children: React.ReactNode;
};

type State = {
  hasError: boolean;
  error: Error | null;
};

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <div className="onboarding-card" style={{ textAlign: "center" }}>
            <span className="brand-mark" style={{ margin: "0 auto 16px" }}>
              B
            </span>
            <h2>Une erreur est survenue</h2>
            <p style={{ color: "var(--muted)", margin: "8px 0 20px" }}>
              {this.state.error?.message || "Erreur inconnue"}
            </p>
            <button
              className="confirm"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
            >
              Recharger l&rsquo;application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
