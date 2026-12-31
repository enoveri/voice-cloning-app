import Link from "next/link";
import { Screen, Book, Arrow } from "@/components/icons";
export default function MediaLinks() {
  return (
    <div className="media-links">
      <Link href="/studio/video">
        <i>
          <Screen />
        </i>
        <span>
          <b>Video voiceover</b>
          <small>Upload footage. Get timed narration.</small>
        </span>
        <Arrow />
      </Link>
      <Link href="/studio/audiobook">
        <i>
          <Book />
        </i>
        <span>
          <b>Audiobook</b>
          <small>Turn a book into narrated chapters.</small>
        </span>
        <Arrow />
      </Link>
    </div>
  );
}
