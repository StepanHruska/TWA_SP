
import { NextRequest, NextResponse } from "next/server";
import { firebaseRequest } from "@/lib/firebase";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const resolvedParams = await params;
  const data = await req.json();

  await firebaseRequest(`/cars/${resolvedParams.key}`, {
    method: "PATCH",
    body: data,
  });

  return NextResponse.json({ message: "updated" });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const resolvedParams = await params;
  
  await firebaseRequest(`/cars/${resolvedParams.key}`, {
    method: "DELETE",
  });

  return NextResponse.json({ message: "deleted" });
}