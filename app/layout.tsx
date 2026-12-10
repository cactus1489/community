import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"우리들의 대화 | 친구와 Gemini",description:"최대 6명의 친구와 제미나이가 자연스럽게 함께하는 대화 공간.",robots:{index:false,follow:false}};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="ko"><body>{children}</body></html>;}