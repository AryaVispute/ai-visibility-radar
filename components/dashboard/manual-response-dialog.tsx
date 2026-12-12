"use client";

import { ClipboardPaste } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { addManualResponseAction } from "@/app/dashboard/runs/[id]/actions";
import { useNotify } from "@/components/dashboard/notices-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ManualTag } from "@/components/shared/manual-tag";
import type { Model, Prompt } from "@/lib/types";
import { ANSWER_MIN } from "@/lib/validation";

interface ManualResponseDialogProps {
  runId: string;
  manualModels: Pick<Model, "id" | "displayName">[];
  prompts: Pick<Prompt, "id" | "text">[];
  /** Prompt currently open on the page, preselected. */
  defaultPromptId?: string;
  /** "modelId:promptId" pairs that already have a manual answer in this run. */
  taken: string[];
}

function ManualForm({ runId, manualModels, prompts, defaultPromptId, taken, onDone }: ManualResponseDialogProps & { onDone: () => void }) {
  const router = useRouter();
  const notify = useNotify();
  const [modelId, setModelId] = useState(manualModels[0]?.id ?? "");
  const [promptId, setPromptId] = useState(defaultPromptId ?? "");
  const [rawText, setRawText] = useState("");
  const [urls, setUrls] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const duplicate = !!modelId && !!promptId && taken.includes(`${modelId}:${promptId}`);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!modelId) return setError("Choose which free web app answered.");
    if (!promptId) return setError("Choose the prompt you asked.");
    if (duplicate) return setError("This model already has an answer for this prompt in this run.");
    if (rawText.trim().length < ANSWER_MIN) return setError(`Paste the full answer, at least ${ANSWER_MIN} characters.`);
    startTransition(async () => {
      const result = await addManualResponseAction({ runId, modelId, promptId, rawText, citedUrls: urls });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const model = manualModels.find((m) => m.id === modelId)?.displayName ?? "Manual";
      notify({ title: "Manual answer saved", message: `${model}. Labelled as a manual sample.` });
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="manual-model">Free web app</Label>
          <Select value={modelId} onValueChange={(v) => { setModelId(v); setError(null); }}>
            <SelectTrigger id="manual-model" className="w-full">
              <SelectValue placeholder="Choose a model" />
            </SelectTrigger>
            <SelectContent>
              {manualModels.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="manual-prompt">Prompt you asked</Label>
          <Select value={promptId} onValueChange={(v) => { setPromptId(v); setError(null); }}>
            <SelectTrigger id="manual-prompt" className="w-full min-w-0 overflow-hidden [&>span]:block [&>span]:min-w-0 [&>span]:truncate">
              <SelectValue placeholder="Choose a prompt" />
            </SelectTrigger>
            <SelectContent className="max-w-[min(32rem,calc(100vw-2rem))]">
              {prompts.map((p) => (
                <SelectItem key={p.id} value={p.id} className="whitespace-normal">
                  {p.text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="manual-answer">Answer</Label>
        <Textarea
          id="manual-answer"
          value={rawText}
          onChange={(e) => { setRawText(e.target.value); setError(null); }}
          rows={9}
          className="max-h-[40vh]"
          placeholder="Paste the whole answer, exactly as the app showed it."
          aria-describedby="manual-answer-hint"
        />
        <p id="manual-answer-hint" className="text-sm text-muted-foreground">
          Ask in a new chat, signed out or with memory off, and paste the first answer.
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="manual-urls">Cited links (optional)</Label>
        <Textarea
          id="manual-urls"
          value={urls}
          onChange={(e) => { setUrls(e.target.value); setError(null); }}
          rows={3}
          className="num text-xs"
          placeholder={"https://www.g2.com/categories/…\nOne link per line"}
        />
      </div>
      {error || duplicate ? (
        <p role="alert" className="text-sm font-medium">
          {error ?? "This model already has an answer for this prompt in this run."}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || duplicate}>
          {pending ? "Saving…" : "Save answer"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Admins paste answers from free consumer apps; saved with source "manual". */
export function ManualResponseDialog(props: ManualResponseDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <ClipboardPaste aria-hidden /> Add manual response
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add manual response</DialogTitle>
          <DialogDescription className="space-y-2">
            <span className="block">For models without a free API: ask the prompt in the free web app and paste the answer here.</span>
            <ManualTag />
          </DialogDescription>
        </DialogHeader>
        {open ? <ManualForm {...props} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
