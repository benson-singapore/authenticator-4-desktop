import { invoke } from '@tauri-apps/api/tauri';
import { Account, CreateAccountRequest, Group } from '@/types';

export class TauriClient {
  static async getAllAccounts(): Promise<Account[]> {
    return await invoke('get_all_accounts');
  }

  static async createAccount(req: CreateAccountRequest): Promise<Account> {
    return await invoke('create_account', { req });
  }

  static async deleteAccount(accountId: string): Promise<void> {
    return await invoke('delete_account', { accountId });
  }

  static async updateAccount(
    accountId: string,
    name?: string,
    group?: string,
    issuer?: string,
    colorTag?: string
  ): Promise<Account> {
    return await invoke('update_account', {
      accountId,
      name,
      group,
      issuer,
      colorTag,
    });
  }

  static async getGroups(): Promise<Group[]> {
    return await invoke('get_groups');
  }

  static async createGroup(name: string): Promise<void> {
    return await invoke('create_group', { name });
  }

  static async renameGroup(oldName: string, newName: string): Promise<void> {
    return await invoke('rename_group', { oldName, newName });
  }

  static async deleteGroup(name: string): Promise<void> {
    return await invoke('delete_group', { name });
  }

  static async reorderGroup(name: string, direction: 'up' | 'down'): Promise<void> {
    return await invoke('reorder_group', { name, direction });
  }

  static async verifyMasterPassword(password: string): Promise<boolean> {
    const result = await invoke<{ valid: boolean }>('verify_master_password', {
      password,
    });
    return result.valid;
  }

  static async setMasterPassword(password: string): Promise<void> {
    return await invoke('set_master_password', { password });
  }

  static async exportBackup(): Promise<{ filename: string; path: string }> {
    return await invoke('export_backup');
  }

  static async importBackup(
    filePath: string,
    password?: string
  ): Promise<{ success: boolean; importedCount: number }> {
    return await invoke('import_backup', { filePath, password });
  }

  static async getAppSettings(): Promise<{ master_password_set: boolean }> {
    return await invoke('get_app_settings');
  }

  static async exportAccounts(accountIds: string[]): Promise<{ qr_code_data: string | null; encrypted_data: string }> {
    return await invoke('export_accounts', { accountIds });
  }

  static async exportAccountTotp(accountId: string, password: string): Promise<{ qr_code_data: string; secret: string }> {
    return await invoke('export_account_totp', { accountId, password });
  }

  static async saveExportToFile(exportData: { encrypted_data: string }): Promise<{ path: string }> {
    return await invoke('save_export_to_file', { exportData: exportData.encrypted_data });
  }

  static async importFromQR(qrData: string, password?: string): Promise<{ imported_count: number }> {
    return await invoke('import_from_qr', { qrData, password });
  }

  static async importFromFile(filePath: string, password?: string): Promise<{ imported_count: number }> {
    return await invoke('import_from_file', { filePath, password });
  }

  static async pickFile(): Promise<string | null> {
    return await invoke('pick_file');
  }

  static async detectQRCode(imageData: ArrayBuffer): Promise<string | null> {
    return await invoke('detect_qr_code', { imageData: Array.from(new Uint8Array(imageData)) });
  }

  static async reorderAccount(accountId: string, direction: 'up' | 'down'): Promise<boolean> {
    try {
      const result = await invoke<{ success: boolean }>('reorder_account', {
        accountId,
        direction,
      });
      console.log('Reorder result:', result);
      return result.success;
    } catch (error) {
      console.error('Failed to reorder account:', error);
      throw error; // Re-throw to let the caller handle it
    }
  }

  static async deleteAccountWithPassword(accountId: string, password: string): Promise<boolean> {
    try {
      const result = await invoke<{ success: boolean }>('delete_account_with_password', {
        accountId,
        password,
      });
      return result.success;
    } catch (error) {
      console.error('Failed to delete account:', error);
      throw error;
    }
  }

  static async deleteAccountsBatch(accountIds: string[], password: string): Promise<boolean> {
    try {
      const result = await invoke<{ success: boolean }>('delete_accounts_batch', {
        accountIds,
        password,
      });
      return result.success;
    } catch (error) {
      console.error('Failed to delete accounts:', error);
      throw error;
    }
  }
}

