import { motion } from "framer-motion"
import clsx from "clsx"

export default function DistroValidity({
  layoutId,
  className,
}: {
  layoutId: string
  className?: string
}) {
  return (
    <motion.div
      layoutId={layoutId}
      className={clsx("bg-flathub-electric-violet" , className)}
    />
  )
}

// colours 
// bg-green-500 //greeeennnn veryyy
// bg-flathub-celestial-blue 
// bg-flathub-electric-violet //BACKGROUND
// bg-flathub-status-green
// bg-flathub-status-yellow
// bg-flathub-status-red
// bg-flathub-status-orange
// bg-flathub-gainsborow
// bg-flathub-arsenic
