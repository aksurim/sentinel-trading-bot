"use client";

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type SignatureTypeOption = '0' | '1' | '2';

interface AddAccountModalProps {
  backendUrl: string;
  backendToken?: string;
}

export function AddAccountModal({ backendUrl, backendToken }: AddAccountModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    walletAddress: '',
    privateKey: '',
    apiKey: '',
    secret: '',
    passphrase: '',
    signatureType: '2' as SignatureTypeOption,
  });

  const signatureTypeLabels: Record<SignatureTypeOption, string> = {
    '0': 'Padrão (EOA)',
    '1': 'Delegada (Proxy)',
    '2': 'Cofre (Gnosis Safe)',
  };

  const signatureTypeHints: Record<SignatureTypeOption, string> = {
    '0': 'Wallet nova criada no MetaMask',
    '1': 'Conta Magic Link do Polymarket',
    '2': 'Conta criada no site polymarket.com (recomendado)',
  };

  function resetForm(): void {
    setFormData({
      name: '',
      walletAddress: '',
      privateKey: '',
      apiKey: '',
      secret: '',
      passphrase: '',
      signatureType: '2',
    });
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }

  function handleSelectChange(e: React.ChangeEvent<HTMLSelectElement>): void {
    setFormData((prev) => ({ ...prev, signatureType: e.target.value as SignatureTypeOption }));
  }

  function validateForm(): string | null {
    if (!formData.name.trim()) {
      return 'Nome da conta é obrigatório.';
    }

    if (!formData.walletAddress.trim()) {
      return 'Endereço da carteira é obrigatório.';
    }

    if (!formData.walletAddress.trim().startsWith('0x')) {
      return 'Endereço deve iniciar com 0x.';
    }

    if (!formData.privateKey.trim()) {
      return 'Chave privada é obrigatória.';
    }

    if (!formData.privateKey.trim().startsWith('0x')) {
      return 'Chave privada deve iniciar com 0x.';
    }

    if (!formData.apiKey.trim()) {
      return 'API Key é obrigatória.';
    }

    if (!formData.secret.trim()) {
      return 'Secret é obrigatório.';
    }

    if (!formData.passphrase.trim()) {
      return 'Passphrase é obrigatória.';
    }

    return null;
  }

  async function handleSave(): Promise<void> {
    if (!backendToken) {
      toast.error('Sessão inválida. Faça login novamente.');
      return;
    }

    try {
      setIsSaving(true);
      const validationError = validateForm();

      if (validationError) {
        throw new Error(validationError);
      }

      const payload = {
        name: formData.name.trim(),
        walletAddress: formData.walletAddress.trim(),
        privateKey: formData.privateKey.trim(),
        apiKey: formData.apiKey.trim(),
        secret: formData.secret.trim(),
        passphrase: formData.passphrase.trim(),
        signatureType: Number(formData.signatureType),
      };

      const response = await fetch(`${backendUrl}/accounts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${backendToken}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const responseBody = (await response.json().catch(() => null)) as
          | { message?: string | string[] }
          | null;

        const backendMessage = Array.isArray(responseBody?.message)
          ? responseBody.message.join(' | ')
          : responseBody?.message;

        throw new Error(backendMessage ?? 'Falha ao adicionar conta.');
      }

      const newAccount = await response.json();
      toast.success(`Conta "${newAccount.name}" adicionada com sucesso!`);
      resetForm();
      setIsOpen(false);
      router.refresh();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Falha ao adicionar conta.';
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button type="button">Adicionar conta</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto border border-[color:var(--border)] bg-[color:var(--bg-secondary)] text-[color:var(--text-primary)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar Nova Conta</DialogTitle>
          <DialogDescription className="text-[color:var(--text-secondary)]">
            Configure uma conta Polymarket para usar com o Sentinel Bot.
            <div className="mt-3 rounded-lg bg-blue-950 p-3 text-sm text-blue-200">
              <strong>Dica:</strong> Para contas criadas no site polymarket.com, selecione sempre{' '}
              <strong>Cofre (Gnosis Safe)</strong>. Encontre API Key, Secret e Passphrase em:{' '}
              <code className="bg-blue-900 px-2 py-1">polymarket.com/settings → Códigos do Construtor</code>
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Nome */}
          <div className="space-y-2">
            <Label htmlFor="account-name">Nome da Conta</Label>
            <Input
              id="account-name"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="Ex.: Conta Principal"
              disabled={isSaving}
            />
          </div>

          {/* Tipo de Assinatura */}
          <div className="space-y-2">
            <Label htmlFor="account-signature-type">Tipo de Assinatura</Label>
            <select
              id="account-signature-type"
              value={formData.signatureType}
              onChange={handleSelectChange}
              disabled={isSaving}
              className="h-10 w-full rounded-md border border-[color:var(--border)] bg-[color:var(--bg-primary)] px-3 text-sm text-[color:var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent-cyan)]"
            >
              <option value="0">{signatureTypeLabels['0']}</option>
              <option value="1">{signatureTypeLabels['1']}</option>
              <option value="2">{signatureTypeLabels['2']}</option>
            </select>
            <p className="text-xs text-gray-400">{signatureTypeHints[formData.signatureType]}</p>
          </div>

          {/* Endereço da Carteira */}
          <div className="space-y-2">
            <Label htmlFor="account-wallet-address">Endereço da Carteira</Label>
            <Input
              id="account-wallet-address"
              name="walletAddress"
              value={formData.walletAddress}
              onChange={handleInputChange}
              placeholder="0x09b1..."
              disabled={isSaving}
            />
            <p className="text-xs text-gray-400">Endereço proxy do polymarket.com/settings</p>
          </div>

          {/* Chave Privada */}
          <div className="space-y-2">
            <Label htmlFor="account-private-key">Chave Privada</Label>
            <Input
              id="account-private-key"
              name="privateKey"
              type="password"
              value={formData.privateKey}
              onChange={handleInputChange}
              placeholder="0x..."
              disabled={isSaving}
              autoComplete="off"
            />
            <p className="text-xs text-gray-400">Nunca será armazenada em texto simples</p>
          </div>

          {/* API Key */}
          <div className="space-y-2">
            <Label htmlFor="account-api-key">API Key</Label>
            <Input
              id="account-api-key"
              name="apiKey"
              value={formData.apiKey}
              onChange={handleInputChange}
              placeholder="019c..."
              disabled={isSaving}
            />
            <p className="text-xs text-gray-400">
              Encontre em polymarket.com/settings → Códigos do Construtor
            </p>
          </div>

          {/* Secret */}
          <div className="space-y-2">
            <Label htmlFor="account-secret">Secret</Label>
            <Input
              id="account-secret"
              name="secret"
              type="password"
              value={formData.secret}
              onChange={handleInputChange}
              placeholder="HgW..."
              disabled={isSaving}
              autoComplete="off"
            />
          </div>

          {/* Passphrase */}
          <div className="space-y-2">
            <Label htmlFor="account-passphrase">Passphrase</Label>
            <Input
              id="account-passphrase"
              name="passphrase"
              type="password"
              value={formData.passphrase}
              onChange={handleInputChange}
              placeholder="d2cb..."
              disabled={isSaving}
              autoComplete="off"
            />
          </div>
        </div>

        <DialogFooter className="bg-transparent p-0 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={() => {
              resetForm();
              setIsOpen(false);
            }}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Adicionando...' : 'Adicionar Conta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

