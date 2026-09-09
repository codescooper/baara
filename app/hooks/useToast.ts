"use client";

import { useState } from "react";

export function useToast() {
  const [notice, setNotice] = useState("");

  const show = (message: string, duration = 1500) => {
    setNotice(message);
    setTimeout(() => setNotice(""), duration);
  };

  return { notice, show };
}
