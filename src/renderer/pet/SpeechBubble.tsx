export function SpeechBubble({ text }: { text: string }) {
  return (
    <div role="status" className="pixel-box max-w-[184px] px-3 py-1.5 text-center text-[13px] leading-snug font-medium break-words">
      {text}
    </div>
  );
}
