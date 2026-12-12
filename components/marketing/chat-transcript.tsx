import { HighlightedResponse } from "@/components/shared/highlighted-response";

interface ChatTranscriptProps {
  question: string;
  answer: string;
  modelName: string;
  ownMentioned: boolean;
}

/** A buyer question and one model's answer, styled as a plain transcript. */
export function ChatTranscript({ question, answer, modelName, ownMentioned }: ChatTranscriptProps) {
  return (
    <figure className="rounded-lg border">
      <div className="border-b px-5 py-4">
        <p className="text-xs text-muted-foreground">Buyer asks</p>
        <p className="mt-1 font-medium leading-snug">{question}</p>
      </div>
      <div className="px-5 py-4">
        <p className="mb-2 text-xs text-muted-foreground">{modelName} answers</p>
        <HighlightedResponse text={answer} className="text-sm" />
      </div>
      <figcaption className="flex items-center justify-between gap-3 border-t px-5 py-3 text-sm">
        <span className="text-muted-foreground">Brands underlined as extracted</span>
        <span className="font-semibold">{ownMentioned ? "AeroLeads mentioned" : "AeroLeads: not mentioned"}</span>
      </figcaption>
    </figure>
  );
}
