"use client";

import { startTransition, useActionState, type FormEvent } from "react";

/**
 * Comme useActionState, mais soumis par onSubmit : React ne vide pas le formulaire après l'envoi,
 * donc ce que la personne a saisi reste en place si le serveur renvoie une erreur.
 */
export function useFormAction<S>(fn: (state: Awaited<S>, form: FormData) => S | Promise<S>, initial: Awaited<S>) {
  const [state, dispatch, pending] = useActionState(fn, initial);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending] as const;
}
