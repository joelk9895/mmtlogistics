import { PrismaClient } from '@prisma/client'

const prismaClientSingleton = () => {
  return new PrismaClient()
}

declare const globalThis: {
  prismaGlobal?: ReturnType<typeof prismaClientSingleton>;
} & typeof global;

const getPrismaClient = () => {
  const currentInstance = globalThis.prismaGlobal
  if (!currentInstance || !(currentInstance as any).vendor) {
    const newInstance = prismaClientSingleton()
    if (process.env.NODE_ENV !== 'production') {
      globalThis.prismaGlobal = newInstance
    }
    return newInstance
  }
  return currentInstance
}

const prisma = getPrismaClient()

export default prisma
