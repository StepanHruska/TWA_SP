import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json();
  const { password } = body;
  
  // Načteme heslo z proměnných prostředí (.env)
  const correctPassword = process.env.ADMIN_PASS;

  if (password === correctPassword) {
    return NextResponse.json({ success: true });
  } else {
    return NextResponse.json({ error: "Nesprávné heslo" }, { status: 401 });
  }
}