import { join } from 'node:path'

export type DataPaths = ReturnType<typeof dataPaths>

export function dataPaths(root: string) {
  const chatsDir = join(root, 'chats')
  return {
    root,
    settings: join(root, 'settings.json'),
    secrets: join(root, 'secrets.json'),
    chatsDir,
    chatFile: (id: string): string => join(chatsDir, `${id}.json`),
    attachmentsDir: (chatId: string): string => join(root, 'attachments', chatId),
    fontsDir: join(root, 'fonts'),
    logsDir: join(root, 'logs')
  }
}
