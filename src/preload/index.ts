import { contextBridge } from 'electron'

contextBridge.exposeInMainWorld('nobu', {})
