import type { ComponentProps } from "react";
import { Link as RouterLink } from "react-router-dom";

type LinkProps = Omit<ComponentProps<typeof RouterLink>, "to"> & {
  href: ComponentProps<typeof RouterLink>["to"];
  prefetch?: boolean;
  scroll?: boolean;
};

export default function Link({ href, prefetch, scroll, ...props }: LinkProps) {
  void prefetch;
  void scroll;
  return <RouterLink to={href} {...props} />;
}
