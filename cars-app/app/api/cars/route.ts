import { NextRequest, NextResponse } from "next/server";
import { firebaseRequest } from "@/lib/firebase";

export async function GET() {
  const data = await firebaseRequest("/cars");
  return NextResponse.json(data || {});
}

export async function POST(req: NextRequest) {
  const { key, data } = await req.json();

  await firebaseRequest(`/cars/${key}`, {
    method: "PUT",
    body: data,
  });

  return NextResponse.json({ message: "created" });
}