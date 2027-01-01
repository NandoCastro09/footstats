import { useState, type FormEvent } from "react";
import Input from "../Input";
import Modal from "../Modal";
import { useToast } from "../toast/toastContext";
import { useRenameGroup } from "../../hooks/useApi";
import { ApiError } from "../../services/api";

interface RenameGroupModalProps {
  isOpen: boolean;
  groupId: string;
  currentName: string;
  onClose: () => void;
}

/** Só o dono vê: troca o nome do bolão. O link de convite continua o mesmo. */
export default function RenameGroupModal({ isOpen, groupId, currentName, onClose }: RenameGroupModalProps) {
  const toast = useToast();
  const renameMutation = useRenameGroup();
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | undefined>();

  function close() {
    if (renameMutation.isPending) return;
    setName(currentName);
    setError(undefined);
    onClose();
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 3) return setError("O nome precisa ter pelo menos 3 caracteres.");
    if (trimmed === currentName) return close();
    setError(undefined);
    try {
      const group = await renameMutation.mutateAsync({ id: groupId, name: trimmed });
      toast.success("Nome atualizado", group.name);
      setName(group.name);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? (err.details?.name ?? err.message) : "Tente de novo.");
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Renomear bolão"
      onClose={close}
      onConfirm={() => save()}
      confirmText="Salvar"
      confirmLoading={renameMutation.isPending}
    >
      <form onSubmit={save} noValidate>
        <Input
          label="Nome do bolão"
          required
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error}
          hint="O link de convite continua o mesmo."
        />
      </form>
    </Modal>
  );
}
