import { MessageSquareText } from "lucide-react";

export function EmptyConversation({
  title = "Bạn chưa có cuộc trò chuyện nào.",
  description = "Khi bạn nhắn người bán, cuộc trò chuyện sẽ xuất hiện tại đây.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="neo-panel grid min-h-56 place-items-center p-6 text-center">
      <div>
        <div className="mx-auto grid h-14 w-14 place-items-center border-2 border-black bg-acid shadow-brutal">
          <MessageSquareText className="h-7 w-7 text-black" />
        </div>
        <h2 className="mt-5 text-xl font-black uppercase text-black sm:text-2xl">
          {title}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-6 text-muted">
          {description}
        </p>
      </div>
    </div>
  );
}
