import Image from "next/image"
import { motion } from "framer-motion"
import clsx from "clsx"

export default function DistroLogo({
  src,
  darkSrc,
  alt,
  size,
  layoutId,
  className,
  priority,
}: {
  src: string
  darkSrc?: string | null
  alt: string
  size: number
  layoutId: string
  className?: string
  priority?: boolean
}) {
  return (
    <motion.div layoutId={layoutId}>
      <Image
        src={src}
        alt={alt}
        width={size}
        height={size}
        className={clsx(className, darkSrc && "dark:hidden")}
        priority={priority}
      />
      {darkSrc && (
        <Image
          src={darkSrc}
          alt={alt}
          width={size}
          height={size}
          className={clsx(className, "hidden dark:block")}
          priority={priority}
        />
      )}
    </motion.div>
  )
}
