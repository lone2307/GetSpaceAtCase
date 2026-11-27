import React, { createContext, useCallback, useContext, useState } from "react";
import { Modal, Button } from "../components/ui";

const SystemDialogContext = createContext(null);

export function SystemDialogProvider({ children }) {
  const [dialog, setDialog] = useState({
    isOpen: false,
    title: "",
    message: "",
    variant: "info", // info | success | warning | error
    mode: "alert", // alert | confirm
    resolve: null,
  });

  const closeDialog = useCallback(() => {
    setDialog((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const showAlert = useCallback(({ title, message, variant = "info" }) => {
    return new Promise((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        variant,
        mode: "alert",
        resolve,
      });
    });
  }, []);

  const showConfirm = useCallback(({ title, message, variant = "warning" }) => {
    return new Promise((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        variant,
        mode: "confirm",
        resolve,
      });
    });
  }, []);

  function handleConfirm() {
    if (dialog.resolve) {
      if (dialog.mode === "confirm") {
        dialog.resolve(true);
      } else {
        dialog.resolve();
      }
    }
    closeDialog();
  }

  function handleCancel() {
    if (dialog.resolve && dialog.mode === "confirm") {
      dialog.resolve(false);
    }
    closeDialog();
  }

  const value = {
    showAlert,
    showInfo: (message, title = "Info") =>
      showAlert({ title, message, variant: "info" }),
    showSuccess: (message, title = "Success") =>
      showAlert({ title, message, variant: "success" }),
    showError: (message, title = "Error") =>
      showAlert({ title, message, variant: "error" }),
    showWarning: (message, title = "Warning") =>
      showAlert({ title, message, variant: "warning" }),
    showConfirm,
  };

  let badgeClass = "system-dialog-badge";
  if (dialog.variant === "success") badgeClass += " system-dialog-badge-success";
  else if (dialog.variant === "error") badgeClass += " system-dialog-badge-error";
  else if (dialog.variant === "warning") badgeClass += " system-dialog-badge-warning";
  else badgeClass += " system-dialog-badge-info";

  return (
    <SystemDialogContext.Provider value={value}>
      {children}
      {dialog.isOpen && (
        <Modal
          isOpen={dialog.isOpen}
          onClose={handleCancel}
          title={dialog.title}
          size="small"
        >
          <div className="system-dialog-content">
            <div className={badgeClass}>
              {dialog.variant === "success" && "✓"}
              {dialog.variant === "error" && "!"}
              {dialog.variant === "warning" && "!"}
              {dialog.variant === "info" && "i"}
            </div>
            <p className="system-dialog-message">{dialog.message}</p>
          </div>
          <div className="system-dialog-actions">
            {dialog.mode === "confirm" && (
              <Button variant="ghost" onClick={handleCancel}>
                Cancel
              </Button>
            )}
            <Button
              variant={
                dialog.variant === "error"
                  ? "danger"
                  : dialog.variant === "warning"
                  ? "outline"
                  : "primary"
              }
              onClick={handleConfirm}
            >
              {dialog.mode === "confirm" ? "Confirm" : "OK"}
            </Button>
          </div>
        </Modal>
      )}
    </SystemDialogContext.Provider>
  );
}

export function useSystemDialog() {
  const ctx = useContext(SystemDialogContext);
  if (!ctx) {
    throw new Error("useSystemDialog must be used within SystemDialogProvider");
  }
  return ctx;
}

