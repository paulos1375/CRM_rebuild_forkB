"use client"

import {cva,type VariantProps} from "class-variance-authority"
import type {ButtonHTMLAttributes} from "react"

const buttonVariants=cva("button",{
  variants:{
    variant:{primary:"primary",secondary:"secondary",ghost:"ghost",danger:"danger"},
  },
  defaultVariants:{variant:"secondary"},
})

export function Button({variant,className,type="button",...props}:ButtonHTMLAttributes<HTMLButtonElement>&VariantProps<typeof buttonVariants>) {
  return <button data-slot="button" className={buttonVariants({variant,className})} type={type} {...props}/>
}
