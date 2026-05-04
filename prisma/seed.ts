import { prisma } from "../lib/db";
import { buildFallbackBrief } from "../lib/extractor";
import { parseEmailThread } from "../lib/parser";
import { createThreadWithBrief } from "../lib/persistence";
import { sampleThread } from "../lib/sample";

async function main() {
  await prisma.actionEvent.deleteMany();
  await prisma.actionItem.deleteMany();
  await prisma.riskFlag.deleteMany();
  await prisma.decision.deleteMany();
  await prisma.objection.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.stakeholder.deleteMany();
  await prisma.message.deleteMany();
  await prisma.thread.deleteMany();

  const messages = parseEmailThread(sampleThread);
  const brief = buildFallbackBrief(messages);
  await createThreadWithBrief(sampleThread, messages, brief);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
