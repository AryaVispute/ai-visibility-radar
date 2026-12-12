"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Prompt } from "@/lib/types";

interface DeletePromptDialogProps {
  prompt: Prompt | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (prompt: Prompt) => void;
  pending?: boolean;
}

export function DeletePromptDialog({ prompt, onOpenChange, onConfirm, pending = false }: DeletePromptDialogProps) {
  return (
    <Dialog open={!!prompt} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this prompt?</DialogTitle>
          <DialogDescription>
            It won&apos;t be asked in future runs. Answers from past runs stay in their reports.
          </DialogDescription>
        </DialogHeader>
        {prompt ? <blockquote className="border-l-2 border-foreground pl-3 text-sm">{prompt.text}</blockquote> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => prompt && onConfirm(prompt)} disabled={pending}>
            {pending ? "Deleting…" : "Delete prompt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
