import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** Hands a file to the phone's share sheet (save to Files, WhatsApp, email...), or downloads it in a browser. */
export async function shareFile(name: string, base64: string, mime: string) {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache })
    await Share.share({ title: name, files: [uri] })
    return
  }
  const a = document.createElement('a')
  a.href = `data:${mime};base64,${base64}`
  a.download = name
  a.click()
}

/** UTF-8 text as base64, for text files with Arabic in them. */
export function textToBase64(text: string) {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
