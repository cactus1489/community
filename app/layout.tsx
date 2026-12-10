import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"우리 셋의 대화 | 친구와 Gemini",description:"친구와 나, 그리고 제미나이가 함께하는 작은 대화 공간.",robots:{index:false,follow:false}};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="ko"><body>{children}</body></html>;}