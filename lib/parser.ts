export type ParsedMessage = {
  localId: string;
  sender: string;
  sentAt: Date | null;
  subject: string | null;
  body: string;
};

type HeaderBag = {
  from?: string;
  date?: string;
  sent?: string;
  subject?: string;
};

const headerPattern = /^(From|Date|Sent|Subject):\s*(.+)$/i;

export function parseEmailThread(rawThread: string): ParsedMessage[] {
  const normalized = rawThread.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return [];
  }

  const blocks = splitIntoBlocks(normalized);
  const messages = blocks.map(parseBlock).filter((message) => message.body.length > 0);

  if (messages.length === 0) {
    return [
      {
        localId: "M1",
        sender: "Unknown sender",
        sentAt: null,
        subject: null,
        body: normalized
      }
    ];
  }

  return messages.map((message, index) => ({
    ...message,
    localId: `M${index + 1}`
  }));
}

function splitIntoBlocks(text: string): string[] {
  const lines = text.split("\n");
  const starts: number[] = [];

  lines.forEach((line, index) => {
    if (/^From:\s*.+/i.test(line) || /^On .+ wrote:$/i.test(line)) {
      starts.push(index);
    }
  });

  if (starts.length <= 1) {
    return [text];
  }

  return starts.map((start, index) => {
    const end = starts[index + 1] ?? lines.length;
    return lines.slice(start, end).join("\n").trim();
  });
}

function parseBlock(block: string): ParsedMessage {
  const lines = block.split("\n");
  const headers: HeaderBag = {};
  let bodyStart = 0;

  for (let index = 0; index < Math.min(lines.length, 12); index += 1) {
    const match = lines[index].match(headerPattern);
    if (!match) {
      if (lines[index].trim() === "") {
        bodyStart = index + 1;
        continue;
      }
      if (Object.keys(headers).length > 0) {
        bodyStart = index;
      }
      break;
    }

    headers[match[1].toLowerCase() as keyof HeaderBag] = match[2].trim();
    bodyStart = index + 1;
  }

  if (/^On .+ wrote:$/i.test(lines[0])) {
    headers.from = lines[0].replace(/^On\s+/i, "").replace(/\s+wrote:$/i, "");
    bodyStart = 1;
  }

  const body = cleanBody(lines.slice(bodyStart).join("\n"));

  return {
    localId: "M1",
    sender: headers.from ?? "Unknown sender",
    sentAt: parseEmailDate(headers.date ?? headers.sent),
    subject: headers.subject ?? null,
    body
  };
}

function cleanBody(body: string): string {
  return body
    .split("\n")
    .filter((line) => !/^>/.test(line.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseEmailDate(value?: string): Date | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
